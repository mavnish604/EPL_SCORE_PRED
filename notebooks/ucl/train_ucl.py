"""Refresh UCL results and train one shared, stadium-aware expected-goals model."""

import argparse
from collections import defaultdict, deque
from datetime import date, datetime
import hashlib
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.request import urlopen

import joblib
import numpy as np
import pandas as pd
from scipy.stats import skellam
from scipy.optimize import brentq
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_poisson_deviance
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder
from xgboost import XGBRegressor

from ucl_venues import UNKNOWN_VENUE, attach_venues, canonical_venue

ROOT = Path(__file__).resolve().parent
RAW_COLUMNS = ['Date', 'Season', 'Round', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG', 'FTR']
FORM_COLUMNS = ['Home_GoalsScored_Last5', 'Home_GoalsConceded_Last5',
                'Away_GoalsScored_Last5', 'Away_GoalsConceded_Last5']
FEATURES = ['HomeTeam', 'AwayTeam', *FORM_COLUMNS]
GOAL_FORM_COLUMNS = ['Team_GoalsScored_Last5', 'Team_GoalsConceded_Last5',
                     'Opponent_GoalsScored_Last5', 'Opponent_GoalsConceded_Last5']
GOAL_FEATURES = ['Team', 'Opponent', *GOAL_FORM_COLUMNS, 'Venue']
GOAL_MODEL_FILE = 'UCL_expected_goals_model.pkl'
ALIASES = {
    'Athletic Club': 'Athletic Bilbao', 'Arsenal FC': 'Arsenal',
    'PSV': 'PSV Eindhoven', 'Royale Union Saint-Gilloise': 'Union Saint-Gilloise',
    'Juventus FC': 'Juventus', 'Sport Lisboa e Benfica': 'Benfica',
    'Qarabağ Ağdam FK': 'Qarabağ FK', 'Qarabag FK': 'Qarabağ FK',
    'Tottenham Hotspur FC': 'Tottenham Hotspur', 'Villarreal CF': 'Villarreal',
    'Real Madrid CF': 'Real Madrid', 'Olympique de Marseille': 'Olympique Marseille',
    'SK Slavia Praha': 'Slavia Praha', 'FK Bodø/Glimt': 'Bodo/Glimt',
    'Bodø/Glimt': 'Bodo/Glimt', 'PAE Olympiakos SFP': 'Olympiacos',
    'Olympiakos Piraeus': 'Olympiacos', 'Paphos FC': 'Paphos', 'AFC Ajax': 'Ajax',
    'FC Internazionale Milano': 'Inter', 'Liverpool FC': 'Liverpool',
    'Club Atlético de Madrid': 'Atletico Madrid', 'Atlético de Madrid': 'Atletico Madrid',
    'Paris Saint-Germain FC': 'Paris SG', 'Paris Saint-Germain': 'Paris SG',
    'Atalanta BC': 'Atalanta', 'FC Bayern München': 'Bayern Munich',
    'Bayern München': 'Bayern Munich', 'Chelsea FC': 'Chelsea',
    'FC København': 'FC Copenhagen', 'Bayer 04 Leverkusen': 'Bayer Leverkusen',
    'Club Brugge KV': 'Club Brugge', 'AS Monaco FC': 'Monaco',
    'Newcastle United FC': 'Newcastle', 'FC Barcelona': 'Barcelona',
    'Manchester City FC': 'Manchester City', 'SSC Napoli': 'Napoli',
    'Galatasaray SK': 'Galatasaray', 'Sporting Clube de Portugal': 'Sporting CP',
    'FK Kairat': 'Kairat', 'Leipzig': 'RB Leipzig', 'Lens': 'RC Lens',
    'Racing Club de Lens': 'RC Lens', 'Fenerbahçe': 'Fenerbahce',
    'Viking': 'Viking FK', 'AEK Athen': 'AEK Athens',
    'AC Sparta Praha': 'Sparta Prague', 'AS Monaco': 'Monaco', 'AS Roma': 'Roma',
    'Aston Villa FC': 'Aston Villa', 'Atlético Madrid': 'Atletico Madrid',
    'BSC Young Boys': 'Young Boys', 'Bologna FC 1909': 'Bologna', 'Celtic FC': 'Celtic',
    'Crvena Zvezda': 'Red Star Belgrade', 'FK Crvena Zvezda': 'Red Star Belgrade',
    'FC Porto': 'Porto', 'FC Red Bull Salzburg': 'Salzburg', 'RB Salzburg': 'Salzburg',
    'FK Shakhtar Donetsk': 'Shakhtar Donetsk', 'Feyenoord Rotterdam': 'Feyenoord',
    'GNK Dinamo Zagreb': 'Dinamo Zagreb', 'Girona FC': 'Girona', 'KRC Genk': 'Genk',
    'Lille OSC': 'Lille', 'Manchester United FC': 'Manchester United',
    'Olympique Lyonnais': 'Lyon', 'Olympique Lyon': 'Lyon',
    'PFC Ludogorets Razgrad': 'Ludogorets', 'RSC Anderlecht': 'Anderlecht',
    'Rangers FC': 'Rangers', 'Real Sociedad de Fútbol': 'Real Sociedad',
    'SL Benfica': 'Benfica', 'SS Lazio': 'Lazio', 'Lazio Roma': 'Lazio',
    'Sevilla FC': 'Sevilla', 'Stade Brestois 29': 'Stade Brestois',
    'Valencia CF': 'Valencia', 'VfB Stuttgart': 'Stuttgart', 'VfL Wolfsburg': 'Wolfsburg',
    'ŠK Slovan Bratislava': 'Slovan Bratislava', 'Frankfurt': 'Eintracht Frankfurt',
    'Sporting Clube de Braga': 'Sporting Braga',
}


def canonical_team(name):
    return ALIASES.get(name.strip(), name.strip())


def parse_openfootball(text, season, as_of):
    """Read scored fixtures only; take 90-minute scores before extra time/penalties."""
    rows, current_date, round_name = [], None, ''
    date_re = re.compile(r'^\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\w+)\s+(\d+)(?:\s+(\d{4}))?\s*$')
    match_re = re.compile(r'^\s*(?:\d{1,2}:\d{2}\s+)?(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(.*)$')
    for line in text.splitlines():
        if line.startswith('▪'):
            round_name = line[1:].strip()
        elif m := date_re.match(line):
            month = datetime.strptime(m[1], '%b').month
            year = int(m[3]) if m[3] else season + (month < 7)
            # COVID-delayed 2019-20 knockout matches run into August 2020.
            # Group sections can restart September without repeating a year.
            if (not m[3] and current_date is not None and current_date.year > season
                    and month >= 7 and not round_name.lower().startswith(('group', 'league'))):
                year = current_date.year
            current_date = date(year, month, int(m[2]))
        elif m := match_re.match(line):
            if current_date is None:
                raise ValueError('Scored match without a date')
            if current_date > as_of:
                continue
            hg, ag = int(m[3]), int(m[4])
            if 'a.e.t.' in m[5]:
                regulation = re.search(r'a\.e\.t\.\s*\((\d+)-(\d+)', m[5])
                if not regulation:
                    raise ValueError(f'Missing regulation-time score: {line}')
                hg, ag = map(int, regulation.groups())
            elif 'pen.' in m[5]:
                raise ValueError(f'Ambiguous shootout score: {line}')
            strip_country = lambda s: re.sub(r'\s*\([A-Z]{3}\)\s*$', '', s).strip()
            rows.append([str(current_date), season, round_name,
                         canonical_team(strip_country(m[1])), canonical_team(strip_country(m[2])),
                         hg, ag, 'H' if hg > ag else 'A' if hg < ag else 'D'])
    return pd.DataFrame(rows, columns=RAW_COLUMNS)


def load_matches(as_of, refresh=False, extra_csvs=()):
    historical = pd.read_csv(ROOT / 'UCL_Matches_1970_2025.csv')
    for column in ['HomeTeam', 'AwayTeam']:
        historical[column] = historical[column].map(canonical_team)
    corrections_path = ROOT / 'data/date_corrections.csv'
    date_corrections = pd.read_csv(corrections_path)
    corrected_dates = 0
    for row in date_corrections.itertuples():
        mask = (historical.Season.eq(row.Season) & historical.HomeTeam.eq(row.HomeTeam)
                & historical.AwayTeam.eq(row.AwayTeam) & historical.Date.eq(row.OldDate))
        corrected_dates += int(mask.sum())
        historical.loc[mask, 'Date'] = row.NewDate
    frames = [historical[historical.Season < 2016]]
    source_paths = [ROOT / 'UCL_Matches_1970_2025.csv']
    modern_sources = []
    for season in range(2016, 2027):
        label = f'{season}-{str(season + 1)[-2:]}'
        cached = ROOT / 'data' / f'{label}-cl.txt'
        # Completed snapshots are pinned; refresh the two latest seasons only.
        if refresh and (season >= 2025 or not cached.exists()):
            url = f'https://raw.githubusercontent.com/openfootball/champions-league/master/{label}/cl.txt'
            try:
                with urlopen(url, timeout=30) as response:
                    cached.write_bytes(response.read())
            except HTTPError as exc:
                if exc.code != 404:
                    raise
                print(f'{label}: upstream not available; using checked-in results snapshot.')
        if cached.exists():
            parsed = parse_openfootball(cached.read_text(), season, as_of)
            if parsed.empty and as_of >= date(season, 9, 1):
                raise ValueError(f'No scored fixtures parsed from {cached}')
            if season <= 2024 and as_of >= date(season+1, 9, 1):
                expected = 189 if season == 2024 else 119 if season == 2019 else 125
                if len(parsed) != expected:
                    raise ValueError(f'Incomplete season snapshot: {cached.name}')
            frames.append(parsed)
            if season <= 2024:
                modern_sources.append(parsed)
            source_paths.append(cached)
        else:
            snapshot = ROOT / 'data' / f'{label}-results.csv'
            frames.append(pd.read_csv(snapshot))
            source_paths.append(snapshot)
    old_modern = historical[historical.Season.between(2016, 2024) & (historical.Date <= str(as_of))]
    modern = pd.concat(modern_sources, ignore_index=True)
    audit = old_modern.merge(modern, on=['Date', 'Season', 'HomeTeam', 'AwayTeam'],
                             suffixes=('_old', '_new'), how='outer', indicator=True)
    if (audit._merge != 'both').any():
        raise ValueError('Modern source fixture identities differ from the audited archive')
    changed = audit[audit.FTHG_old.ne(audit.FTHG_new) | audit.FTAG_old.ne(audit.FTAG_new)]
    frames.extend(pd.read_csv(path) for path in extra_csvs)
    source_paths.extend(Path(path) for path in extra_csvs)
    combined = pd.concat(frames, ignore_index=True)
    matches = combined[RAW_COLUMNS + (['Venue'] if 'Venue' in combined else [])]
    matches['Date'] = pd.to_datetime(matches['Date'], errors='raise')
    # Missing scores are unplayed fixtures, never zero-goal draws.
    matches = matches.dropna(subset=['FTHG', 'FTAG'])
    matches = matches[matches['Date'].dt.date <= as_of].copy()
    for column in ['Season', 'FTHG', 'FTAG']:
        values = pd.to_numeric(matches[column], errors='raise')
        if ((values % 1 != 0) | (values < 0)).any():
            raise ValueError(f'Invalid {column}')
        matches[column] = values.astype(int)
    for column in ['HomeTeam', 'AwayTeam']:
        matches[column] = matches[column].map(canonical_team)
    if matches[['HomeTeam', 'AwayTeam']].isna().any().any():
        raise ValueError('Missing team name')
    if (matches.HomeTeam == matches.AwayTeam).any():
        raise ValueError('A team cannot play itself')
    # Season is encoded by its starting year, including January-May matches.
    expected_season = matches['Date'].dt.year - (matches['Date'].dt.month < 7).astype(int)
    # Historical source includes June qualifiers assigned to the following season.
    if not matches.loc[matches.Season >= 2025, 'Season'].eq(expected_season[matches.Season >= 2025]).all():
        raise ValueError('Season does not match fixture date')
    keys = ['Date', 'HomeTeam', 'AwayTeam']
    # Explicit supplemental results override a cached row, making updates idempotent.
    matches = matches.drop_duplicates(keys, keep='last').sort_values(keys).reset_index(drop=True)
    matches['Date'] = matches['Date'].dt.strftime('%Y-%m-%d')
    matches['FTR'] = np.where(matches.FTHG > matches.FTAG, 'H',
                              np.where(matches.FTHG < matches.FTAG, 'A', 'D'))
    venue_path = ROOT / 'data/venues/match_venues.csv'
    matches = attach_venues(matches, venue_path)
    if venue_path.exists():
        source_paths.append(venue_path)
    matches.attrs['input_sources'] = [
        {'file': str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path),
         'sha256': hashlib.sha256(path.read_bytes()).hexdigest()} for path in source_paths]
    matches.attrs['date_corrections_applied'] = corrected_dates
    matches.attrs['modern_score_corrections'] = changed.drop(columns=['_merge']).to_dict(orient='records')
    matches.attrs['corrections_sha256'] = hashlib.sha256(corrections_path.read_bytes()).hexdigest()
    matches.attrs['as_of'] = str(as_of)
    return matches


def build_features(matches):
    """Last five UCL games in the previous year, shrunk using only earlier results.

    All matches on the same date see the same prior history. An unseen team uses
    the earlier tournament mean (1.4 before any history exists).
    """
    df = matches.sort_values(['Date', 'HomeTeam', 'AwayTeam']).reset_index(drop=True).copy()
    history = defaultdict(lambda: deque(maxlen=5))
    total_goals = total_appearances = 0
    features = []
    for day, games in df.groupby('Date', sort=True):
        timestamp = pd.Timestamp(day)
        prior = total_goals / total_appearances if total_appearances else 1.4
        for row in games.itertuples():
            values = []
            for team in [row.HomeTeam, row.AwayTeam]:
                past = [g for g in history[team] if (timestamp - g[0]).days <= 365]
                values.extend([(sum(g[1] for g in past) + 3 * prior) / (len(past) + 3),
                               (sum(g[2] for g in past) + 3 * prior) / (len(past) + 3)])
            features.append(values)
        for row in games.itertuples():
            history[row.HomeTeam].append((timestamp, row.FTHG, row.FTAG))
            history[row.AwayTeam].append((timestamp, row.FTAG, row.FTHG))
            total_goals += row.FTHG + row.FTAG
            total_appearances += 2
    df[FORM_COLUMNS] = features
    return df


def make_pipeline(side, optimized=True):
    """Legacy venue-specific regressor, retained for the historical DC benchmark."""
    preprocessor = ColumnTransformer([
        ('cat', OrdinalEncoder(handle_unknown='use_encoded_value', unknown_value=-1), FEATURES[:2]),
        ('num', SimpleImputer(strategy='mean'), FORM_COLUMNS),
    ])
    params = dict(n_estimators=300, max_depth=5,
                  learning_rate=0.03 if side == 'home' else 0.05,
                  subsample=0.9 if side == 'home' else 0.8,
                  colsample_bytree=0.9 if side == 'home' else 0.8)
    if not optimized:
        params = dict(n_estimators=1000, max_depth=6)
    return Pipeline([('preprocessor', preprocessor),
                     ('model', XGBRegressor(objective='count:poisson', random_state=42,
                                           n_jobs=2, **params))])


def team_perspective(frame, side):
    """Represent one team's scoring task without exposing its fixture position."""
    if side not in {'home', 'away'}:
        raise ValueError('side must be home or away')
    own, other = ('Home', 'Away') if side == 'home' else ('Away', 'Home')
    columns = [f'{own}Team', f'{other}Team',
               f'{own}_GoalsScored_Last5', f'{own}_GoalsConceded_Last5',
               f'{other}_GoalsScored_Last5', f'{other}_GoalsConceded_Last5']
    result = frame[columns].copy()
    result.columns = GOAL_FEATURES[:-1]
    result['Venue'] = frame['Venue'].map(canonical_venue) if 'Venue' in frame else UNKNOWN_VENUE
    return result[GOAL_FEATURES]


def team_examples(frame):
    """Expand fixtures only after chronological splitting; keep both goals together."""
    inputs = pd.concat([team_perspective(frame, 'home'), team_perspective(frame, 'away')],
                       ignore_index=True)
    targets = np.concatenate([frame.FTHG.to_numpy(), frame.FTAG.to_numpy()])
    weights = np.tile(recency_weights(frame), 2)
    return inputs, targets, weights


def make_goal_pipeline():
    preprocessor = ColumnTransformer([
        ('cat', OrdinalEncoder(handle_unknown='use_encoded_value', unknown_value=-1), ['Team', 'Opponent']),
        ('num', SimpleImputer(strategy='mean'), GOAL_FORM_COLUMNS),
        ('venue', OneHotEncoder(handle_unknown='ignore'), ['Venue']),
    ])
    return Pipeline([('preprocessor', preprocessor),
                     ('model', XGBRegressor(objective='count:poisson', random_state=42,
                                           n_estimators=300, max_depth=5, learning_rate=0.03,
                                           subsample=0.9, colsample_bytree=0.9, n_jobs=2))])


def predict_goal_pair(model, frame, scale=1.0):
    inputs = pd.concat([team_perspective(frame, 'home'), team_perspective(frame, 'away')],
                       ignore_index=True)
    predictions = np.maximum(0.05, np.asarray(model.predict(inputs), dtype=float) * scale)
    return predictions[:len(frame)], predictions[len(frame):]


def recency_weights(frame, half_life=8.0):
    age = (pd.to_datetime(frame.Date).max() - pd.to_datetime(frame.Date)).dt.days / 365.25
    return np.power(0.5, age / half_life).to_numpy()


def fit_scale(actual, predicted):
    """Poisson intercept calibration; estimated on validation results only."""
    return float(np.sum(actual) / np.sum(np.maximum(predicted, 0.05)))


def fit_calibration(validation, home, away):
    """Choose venue calibration on validation results, never the test outcomes.

    Compare goal-mean calibration with a venue correction matching validation's
    home-win rate while preserving its total expected goals. Both retain real
    home advantage; neither imposes a hand-chosen home penalty.
    """
    goal_scales = {'home': fit_scale(validation.FTHG, home),
                   'away': fit_scale(validation.FTAG, away)}
    total = float((validation.FTHG + validation.FTAG).sum())
    home, away = np.maximum(home, 0.05), np.maximum(away, 0.05)
    home_sum, away_sum = float(home.sum()), float(away.sum())
    observed = float((validation.FTHG > validation.FTAG).mean())
    candidates = {'uncalibrated': {'home': 1.0, 'away': 1.0}, 'goal_means': goal_scales}
    if total > 0 and 0 < observed < 1:
        away_scale = lambda h: (total - h * home_sum) / away_sum
        h = brentq(lambda h: float(skellam.sf(0, home * h, away * away_scale(h)).mean()) - observed,
                   1e-6, total / home_sum - 1e-6)
        candidates['home_win_rate_and_total_goals'] = {'home': float(h), 'away': float(away_scale(h))}
    metrics = {method: evaluate(validation, home * scales['home'], away * scales['away'])
               for method, scales in candidates.items()}
    # Address venue bias directly, with a probability-quality guard on validation.
    eligible = [method for method in candidates
                if metrics[method]['outcome_brier'] <= metrics['uncalibrated']['outcome_brier']]
    selected = min(eligible, key=lambda method: abs(metrics[method]['home_win_bias']))
    return candidates[selected], {
        'method': selected,
        'criterion': 'minimum absolute validation home-win bias without worsening validation Brier',
        'validation_brier_candidates': {method: m['outcome_brier'] for method, m in metrics.items()},
        'validation_home_win_bias_candidates': {method: m['home_win_bias'] for method, m in metrics.items()},
    }


def evaluate(frame, home, away):
    home, away = np.maximum(home, 0.05), np.maximum(away, 0.05)
    home_win = skellam.sf(0, home, away)
    away_win = skellam.cdf(-1, home, away)
    probs = np.column_stack([home_win, 1 - home_win - away_win, away_win])
    outcomes = np.column_stack([frame.FTHG > frame.FTAG, frame.FTHG == frame.FTAG, frame.FTHG < frame.FTAG])
    return {
        'matches': len(frame),
        'home_mae': float(mean_absolute_error(frame.FTHG, home)),
        'away_mae': float(mean_absolute_error(frame.FTAG, away)),
        'home_goal_bias': float(np.mean(home - frame.FTHG)),
        'away_goal_bias': float(np.mean(away - frame.FTAG)),
        'predicted_home_win_rate': float(np.mean(home_win)),
        'observed_home_win_rate': float(np.mean(frame.FTHG > frame.FTAG)),
        'home_win_bias': float(np.mean(home_win - (frame.FTHG > frame.FTAG))),
        'outcome_brier': float(np.mean(np.sum((probs - outcomes) ** 2, axis=1))),
        'poisson_deviance': float((mean_poisson_deviance(frame.FTHG, home)
                                   + mean_poisson_deviance(frame.FTAG, away)) / 2),
    }


def supported_teams(models):
    """Teams recognized in both team-role columns of every supplied fit."""
    categories = []
    for model in models:
        encoder = model.named_steps['preprocessor'].named_transformers_['cat']
        categories.extend(set(map(str, values)) for values in encoder.categories_)
    if not categories:
        raise ValueError('Need fitted production models to build the team list')
    return sorted(set.intersection(*categories))


def train_models(df, output_dir=ROOT):
    df = df.copy()
    df['Venue'] = df['Venue'].map(canonical_venue) if 'Venue' in df else UNKNOWN_VENUE
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    train, validation, test = df[df.Season < 2024], df[df.Season == 2024], df[df.Season >= 2025]
    if any(part.empty for part in (train, validation, test)):
        raise ValueError('Need training history, 2024-25 validation, and 2025-26 or later test results')
    report = {
        'as_of': df.attrs.get('as_of'),
        'feature_method': 'prior_matches_only_last5_365_days_shrinkage_3',
        'recency_half_life_years': 8,
        'split': {'train': 'through 2023-24', 'calibration': '2024-25',
                  'test': '2025-26 and completed 2026-27 matches'},
        'production_refit': 'all completed matches after evaluation; test seasons have already been inspected',
        'coverage': {f'{int(s)}-{str(int(s)+1)[-2:]}': int(n)
                     for s, n in df.groupby('Season').size().items()},
        'last_match': str(df.Date.max()), 'models': {},
        'input_sources': df.attrs.get('input_sources', []),
        'date_corrections_applied': df.attrs.get('date_corrections_applied', 0),
        'modern_score_corrections': df.attrs.get('modern_score_corrections', []),
        'corrections_sha256': df.attrs.get('corrections_sha256'),
        'sources': json.loads((ROOT / 'data/sources.json').read_text()),
        'venue_sources': json.loads((ROOT / 'data/venues/sources.json').read_text())
                        if (ROOT / 'data/venues/sources.json').exists() else None,
    }
    inputs, targets, weights = team_examples(train)
    model = make_goal_pipeline()
    model.fit(inputs, targets, model__sample_weight=weights)
    val_home, val_away = predict_goal_pair(model, validation)
    test_home, test_away = predict_goal_pair(model, test)
    # One pooled goal-mean correction; no home/away factors or outcome-bias target.
    scale = fit_scale(np.concatenate([validation.FTHG, validation.FTAG]),
                      np.concatenate([val_home, val_away]))
    report['architecture'] = 'single_team_expected_goals_regressor'
    report['features'] = GOAL_FEATURES
    report['venue_policy'] = 'actual stadium shared by both perspectives; no home/away indicator'
    report['venue_coverage'] = {
        name: {'matches': len(part), 'known_venue_matches': int(part.Venue.ne(UNKNOWN_VENUE).sum())}
        for name, part in [('train', train), ('validation', validation), ('test', test), ('production', df)]
    }
    report['models']['shared'] = {
        'calibration_scale': scale,
        'calibration_method': 'pooled validation goals / pooled predicted goals',
        'validation_before_calibration': evaluate(validation, val_home, val_away),
        'validation_after_calibration': evaluate(validation, val_home * scale, val_away * scale),
        'test_before_calibration': evaluate(test, test_home, test_away),
        'test_after_calibration': evaluate(test, test_home * scale, test_away * scale),
    }
    inputs, targets, weights = team_examples(df)
    model.fit(inputs, targets, model__sample_weight=weights)
    model.ucl_calibration_scale_ = scale
    model.ucl_training_last_match_ = str(df.Date.max())
    model.ucl_training_first_match_ = str(df.Date.min())
    model.ucl_training_matches_ = len(df)
    model.ucl_training_team_rows_ = len(inputs)
    model.ucl_training_seasons_ = sorted(map(int, df.Season.unique()))
    model.ucl_feature_data_sha256_ = hashlib.sha256(df.to_csv(index=False).encode()).hexdigest()
    model.ucl_model_schema_ = 'team_opponent_form_stadium_v1'
    joblib.dump(model, output_dir / GOAL_MODEL_FILE)
    teams = supported_teams([model])
    joblib.dump(teams, output_dir / 'teamlist.pkl')
    venues = sorted(map(str, model.named_steps['preprocessor'].named_transformers_['venue'].categories_[0]))
    joblib.dump([venue for venue in venues if venue != UNKNOWN_VENUE], output_dir / 'venuelist.pkl')
    report['teamlist'] = {
        'count': len(teams),
        'source': 'intersection of Team/Opponent categories in the shared production model',
        'excluded_training_teams': sorted((set(df.HomeTeam) | set(df.AwayTeam))-set(teams)),
    }
    report['production_team_rows'] = len(inputs)
    report['venue_count'] = len(venues) - int(UNKNOWN_VENUE in venues)
    report['feature_data_sha256'] = hashlib.sha256(df.to_csv(index=False).encode()).hexdigest()
    report['versions'] = {module: __import__(module).__version__
                          for module in ['sklearn', 'xgboost', 'pandas', 'numpy', 'scipy', 'joblib']}
    (output_dir / 'training_report.json').write_text(json.dumps(report, indent=2) + '\n')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--as-of', type=date.fromisoformat, default=date.today())
    parser.add_argument('--refresh', action='store_true', help='Download latest OpenFootball season files')
    parser.add_argument('--results-csv', action='append', default=[], help='Supplemental completed results in raw CSV schema')
    parser.add_argument('--previous-home-model', type=Path, help='Optional frozen previous model for comparison')
    parser.add_argument('--previous-away-model', type=Path)
    args = parser.parse_args()
    if bool(args.previous_home_model) != bool(args.previous_away_model):
        parser.error('Supply both previous model paths together')
    matches = load_matches(args.as_of, args.refresh, args.results_csv)
    df = build_features(matches)
    matches.to_csv(ROOT / 'UCL_Matches_1970_2027.csv', index=False)
    df.to_csv(ROOT / 'UCL_df.csv', index=False)
    previous_metrics = None
    if args.previous_home_model:
        test = df[df.Season >= 2025]
        previous = [joblib.load(p) for p in [args.previous_home_model, args.previous_away_model]]
        predictions = [m.predict(test[FEATURES]) * getattr(m, 'ucl_calibration_scale_', 1.0) for m in previous]
        previous_metrics = evaluate(test, *predictions)
    report = train_models(df)
    if previous_metrics:
        report['previous_optimized_on_same_prematch_features'] = previous_metrics
    report['as_of'] = str(args.as_of)
    report['sources'] = json.loads((ROOT / 'data/sources.json').read_text())
    report['supplemental_csvs'] = args.results_csv
    (ROOT / 'training_report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'matches': len(df), 'last_match': report['last_match'],
                      'shared': report['models']['shared']}, indent=2))


if __name__ == '__main__':
    main()
