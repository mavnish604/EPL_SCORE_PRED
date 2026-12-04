"""Inference for the fitted Dixon–Coles model and its outcome-classifier blend."""

from datetime import date
from functools import lru_cache
import json

import joblib
import numpy as np
import pandas as pd

from benchmark_ucl_models import CLASSIFIER_FEATURES, classifier_probabilities
from dixon_coles import DixonColesModel, score_matrix
from train_ucl import FORM_COLUMNS, ROOT, canonical_team


@lru_cache(maxsize=1)
def _bundle():
    model = DixonColesModel.load(ROOT / 'UCL_dixon_coles_model.json')
    classifier = joblib.load(ROOT / 'UCL_outcome_classifier.pkl')
    config = json.loads((ROOT / 'ucl_hybrid_config.json').read_text())
    history = pd.read_csv(ROOT / 'UCL_dixon_coles_features.csv')
    return model, classifier, config, history


def historical_form(history, home, away, match_date):
    """Match the benchmark's prior-only, five-game UCL feature calculation."""
    earlier = history[history.Date < str(match_date)]
    prior = float((earlier.FTHG.sum() + earlier.FTAG.sum()) / (2*len(earlier))) if len(earlier) else 1.4
    result = []
    for team in [home, away]:
        games = earlier[(earlier.HomeTeam == team) | (earlier.AwayTeam == team)].tail(5)
        games = games[(pd.Timestamp(match_date)-pd.to_datetime(games.Date)).dt.days <= 365]
        is_home = games.HomeTeam == team
        scored = np.where(is_home, games.FTHG, games.FTAG).sum()
        conceded = np.where(is_home, games.FTAG, games.FTHG).sum()
        result.extend([(scored+3*prior)/(len(games)+3), (conceded+3*prior)/(len(games)+3)])
    return result


def predict_ucl_fixture(home_team, away_team, *, model_type='hybrid', neutral=False,
                        match_date=None, h_scored=None, h_conceded=None,
                        a_scored=None, a_conceded=None):
    """Return a coherent score distribution and H/D/A probabilities.

    Optional form replaces classifier features only. Dixon–Coles uses its fitted
    team ratings. Omitted form comes from the saved, corrected UCL match history.
    """
    if model_type not in {'hybrid', 'dixon_coles'}:
        raise ValueError("model_type must be 'hybrid' or 'dixon_coles'")
    home_team, away_team = canonical_team(home_team), canonical_team(away_team)
    if not home_team or not away_team or home_team == away_team:
        raise ValueError('Need two distinct, nonempty team names')
    dc, classifier, config, history = _bundle()
    match_date = date.today() if match_date is None else date.fromisoformat(str(match_date))
    if str(match_date) <= config['last_match']:
        raise ValueError('Production ratings include results through '+config['last_match']+
                         '; use a later fixture date or the evaluation artifacts for backtesting.')
    form = historical_form(history, home_team, away_team, match_date)
    supplied = [h_scored, h_conceded, a_scored, a_conceded]
    for i, value in enumerate(supplied):
        if value is not None:
            value = float(value)
            if not np.isfinite(value) or value < 0:
                raise ValueError('Form must be finite, nonnegative goals per match')
            form[i] = value
    row = pd.DataFrame([{'HomeTeam': home_team, 'AwayTeam': away_team,
                         **dict(zip(FORM_COLUMNS, form)), 'Neutral': bool(neutral)}])
    lh, la = dc.predict_rates(row)
    dc_p = dc.predict_proba(row)[0]
    weight = 1.0 if model_type == 'dixon_coles' else config['dc_weight']
    probabilities = dc_p if weight == 1 else weight*dc_p + (1-weight)*classifier_probabilities(classifier, row)[0]
    matrix = score_matrix(float(lh[0]), float(la[0]), dc.rho, probabilities)
    goals = np.arange(matrix.shape[0])
    h_mean = float((matrix*goals[:, None]).sum())
    a_mean = float((matrix*goals[None, :]).sum())
    mode = np.unravel_index(matrix.argmax(), matrix.shape)
    legacy_matrix = matrix[:10, :10]
    legacy_mass = float(legacy_matrix.sum())
    legacy_matrix = legacy_matrix / legacy_mass
    return {
        'competition': 'UEFA Champions League', 'model_type': model_type,
        'home_team': home_team, 'away_team': away_team, 'match_date': str(match_date),
        'neutral_venue': bool(neutral), 'xg_home': round(h_mean, 2), 'xg_away': round(a_mean, 2),
        'home_win_prob': round(float(probabilities[0])*100, 1),
        'draw_prob': round(float(probabilities[1])*100, 1),
        'away_win_prob': round(float(probabilities[2])*100, 1),
        'predicted_score': f'{mode[0]}-{mode[1]}',
        'score_matrix': matrix.tolist(),
        'poisson_matrix': legacy_matrix.tolist(),
        'poisson_matrix_retained_mass': legacy_mass,
        'score_matrix_max_goals': matrix.shape[0]-1,
        'blend_weights': {'dixon_coles': weight, 'xgb_classifier': 1-weight},
        'unknown_teams': [team for team in [home_team, away_team] if team not in dc.teams],
        'form_used': dict(zip(FORM_COLUMNS, form)),
        'form_source': ['explicit' if value is not None else 'prior_ucl_matches' for value in supplied],
        'form_applies_to': 'classifier component only',
        'training_last_match': config['last_match'],
    }
