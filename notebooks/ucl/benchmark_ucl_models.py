"""Compare Dixon–Coles, an XGBoost classifier, their blend, and existing baselines."""

import argparse
from datetime import date
import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.special import gammaln
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from xgboost import XGBClassifier

from dixon_coles import DixonColesModel, neutral_venues, score_matrix, tau_values
from train_ucl import (FEATURES, FORM_COLUMNS, ROOT, build_features,
                       fit_calibration, load_matches, make_pipeline, recency_weights)

CLASSIFIER_FEATURES = [*FEATURES, 'Neutral']
OUTCOME_NAMES = ['home', 'draw', 'away']


def prepare_data(as_of):
    matches = load_matches(as_of)
    features = build_features(matches)
    features['Neutral'] = neutral_venues(features)
    return features


def labels(frame):
    return np.where(frame.FTHG > frame.FTAG, 0, np.where(frame.FTHG == frame.FTAG, 1, 2))


def make_classifier(depth):
    preprocessor = ColumnTransformer([
        ('teams', OneHotEncoder(handle_unknown='ignore'), FEATURES[:2]),
        ('form', SimpleImputer(strategy='mean'), [*FORM_COLUMNS, 'Neutral']),
    ])
    estimator = XGBClassifier(
        objective='multi:softprob', num_class=3, eval_metric='mlogloss',
        n_estimators=250, max_depth=depth, learning_rate=0.03, subsample=0.85,
        colsample_bytree=0.9, min_child_weight=8, reg_lambda=8,
        random_state=42, n_jobs=2,
    )
    return Pipeline([('preprocessor', preprocessor), ('model', estimator)])


def classifier_probabilities(model, frame):
    probabilities = model.predict_proba(frame[CLASSIFIER_FEATURES])
    classes = model.named_steps['model'].classes_
    if list(classes) != [0, 1, 2]:
        raise ValueError('Unexpected classifier class order')
    return probabilities


def outcome_metrics(frame, probabilities):
    y = labels(frame)
    actual = np.eye(3)[y]
    if not np.isfinite(probabilities).all() or np.any(probabilities < 0):
        raise ValueError('Invalid outcome probabilities')
    np.testing.assert_allclose(probabilities.sum(axis=1), 1, atol=1e-6)
    result = {
        'matches': len(frame),
        'outcome_brier': float(np.mean(np.sum((probabilities - actual)**2, axis=1))),
        'outcome_log_loss': float(-np.log(np.maximum(probabilities[np.arange(len(y)), y], 1e-15)).mean()),
        'outcome_accuracy': float((probabilities.argmax(axis=1) == y).mean()),
        'predicted_home_win_rate': float(probabilities[:, 0].mean()),
        'observed_home_win_rate': float((y == 0).mean()),
        'home_win_bias': float((probabilities[:, 0] - (y == 0)).mean()),
        'multiclass_ece_5_bins': 0.0,
    }
    # Classwise five-bin absolute calibration error, averaged over three classes.
    for c in range(3):
        bins = np.minimum((probabilities[:, c] * 5).astype(int), 4)
        for b in range(5):
            subset = bins == b
            if subset.any():
                result['multiclass_ece_5_bins'] += float(subset.mean() * abs(
                    probabilities[subset, c].mean() - actual[subset, c].mean()) / 3)
    return result


def score_metrics(frame, lh, la, rho=0.0, target_probabilities=None):
    home, away = np.asarray(lh).copy(), np.asarray(la).copy()
    yh, ya = frame.FTHG.to_numpy(), frame.FTAG.to_numpy()
    tau = tau_values(yh, ya, home, away, rho)
    logp = yh*np.log(home) - home - gammaln(yh+1) + ya*np.log(away) - away - gammaln(ya+1) + np.log(tau)
    from dixon_coles import outcome_probabilities
    original_probabilities = outcome_probabilities(home, away, rho)
    if target_probabilities is not None:
        y = labels(frame)
        logp += np.log(np.maximum(target_probabilities[np.arange(len(y)), y], 1e-15)
                       / original_probabilities[np.arange(len(y)), y])
    exact_correct = []
    for i, (h, a) in enumerate(zip(lh, la)):
        p = None if target_probabilities is None else target_probabilities[i]
        matrix = score_matrix(float(h), float(a), rho, p)
        mode = np.unravel_index(matrix.argmax(), matrix.shape)
        exact_correct.append(mode == (yh[i], ya[i]))
        if p is not None:
            goals = np.arange(matrix.shape[0])
            home[i] = float((matrix * goals[:, None]).sum())
            away[i] = float((matrix * goals[None, :]).sum())
    return {'home_mae': float(np.abs(home-yh).mean()), 'away_mae': float(np.abs(away-ya).mean()),
            'home_goal_bias': float((home-yh).mean()), 'away_goal_bias': float((away-ya).mean()),
            'score_log_loss': float(-logp.mean()), 'exact_score_accuracy': float(np.mean(exact_correct))}


def paired_brier_difference(frame, candidate, reference):
    actual = np.eye(3)[labels(frame)]
    differences = np.sum((candidate-actual)**2, axis=1) - np.sum((reference-actual)**2, axis=1)
    rng = np.random.default_rng(42)
    boot = differences[rng.integers(0, len(frame), size=(2000, len(frame)))].mean(axis=1)
    return {'candidate_minus_reference': float(differences.mean()),
            'bootstrap_95_percent_interval': np.quantile(boot, [.025, .975]).tolist(),
            'note': 'Exploratory paired fixture bootstrap; ignores dependence between fixtures.'}


def run_benchmark(as_of=date(2026, 10, 19), output_dir=ROOT):
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    frame = prepare_data(as_of)
    train_all = frame[frame.Season < 2024]
    train = train_all[train_all.Season >= 2016]
    validation, test = frame[frame.Season == 2024], frame[frame.Season >= 2025]
    if any(part.empty for part in [train, validation, test]):
        raise ValueError('Need chronological train, validation and test results')
    report = {
        'as_of': str(as_of), 'last_result': str(frame.Date.max()),
        'archive_matches': len(frame),
        'season_counts': {str(int(season)): int(count) for season, count in frame.groupby('Season').size().items()},
        'date_corrections_applied': frame.attrs['date_corrections_applied'],
        'modern_score_corrections': frame.attrs['modern_score_corrections'],
        'split': {'dc_classifier_train': f'2016-17 through 2023-24 ({len(train)} matches)',
                  'regressor_train': f'all seasons through 2023-24 ({len(train_all)} matches)',
                  'validation': f'2024-25 ({len(validation)} matches)',
                  'test': f'2025-26 and partial 2026-27 ({len(test)} matches)'},
        'selection_rule': 'minimum validation multiclass Brier score; test metrics never select weights or parameters',
        'test_status': 'Exploratory comparison: these test seasons were already inspected in the earlier XGBoost work.',
        'models': {}, 'dc_candidates': [], 'classifier_candidates': [], 'blend_candidates': [],
        'input_sources': frame.attrs.get('input_sources', []),
        'corrections_sha256': hashlib.sha256((ROOT/'data/date_corrections.csv').read_bytes()).hexdigest(),
    }
    dc_candidates = []
    for half_life in [0.5, 1.0, 2.0, 4.0]:
        for regularization in [2.0, 8.0]:
            model = DixonColesModel(half_life, regularization).fit(train)
            metrics = outcome_metrics(validation, model.predict_proba(validation))
            result = {'half_life_years': half_life, 'regularization': regularization,
                      'validation_brier': metrics['outcome_brier'], 'rho': model.rho,
                      'fit': model.fit_info}
            report['dc_candidates'].append(result)
            dc_candidates.append((metrics['outcome_brier'], model))
    _, dc = min(dc_candidates, key=lambda item: item[0])
    dc.save(output_dir / 'UCL_dixon_coles_evaluation.json')
    classifier_candidates = []
    for depth in [2, 3]:
        classifier = make_classifier(depth)
        classifier.fit(train[CLASSIFIER_FEATURES], labels(train), model__sample_weight=recency_weights(train, 2.0))
        metrics = outcome_metrics(validation, classifier_probabilities(classifier, validation))
        report['classifier_candidates'].append({'max_depth': depth, 'validation_brier': metrics['outcome_brier']})
        classifier_candidates.append((metrics['outcome_brier'], depth, classifier))
    _, classifier_depth, classifier = min(classifier_candidates, key=lambda item: item[0])
    dc_val = dc.predict_proba(validation)
    clf_val = classifier_probabilities(classifier, validation)
    for weight in [0.0, 0.25, 0.5, 0.75, 1.0]:
        probabilities = weight*dc_val + (1-weight)*clf_val
        report['blend_candidates'].append({'dc_weight': weight,
                                          'validation_brier': outcome_metrics(validation, probabilities)['outcome_brier']})
    chosen = min(report['blend_candidates'], key=lambda item: item['validation_brier'])
    weight = chosen['dc_weight']
    report['selected'] = {'dc_half_life_years': dc.half_life_years, 'dc_regularization': dc.regularization,
                          'classifier_max_depth': classifier_depth, 'dc_weight': weight,
                          'classifier_weight': 1-weight}

    # Refit the regressor benchmark on the corrected chronology, without modifying
    # the user's existing XGBoost production artifacts.
    regressors, reg_scales = {}, {}
    for side, target in [('home', 'FTHG'), ('away', 'FTAG')]:
        model = make_pipeline(side)
        model.fit(train_all[FEATURES], train_all[target], model__sample_weight=recency_weights(train_all))
        regressors[side] = model
    reg_scales, reg_calibration = fit_calibration(
        validation, regressors['home'].predict(validation[FEATURES]), regressors['away'].predict(validation[FEATURES]))
    report['regressor_calibration'] = reg_calibration
    from dixon_coles import outcome_probabilities
    saved_predictions, probabilities_by_fold = [], {}
    for fold, part in [('validation', validation), ('test', test)]:
        dc_p = dc.predict_proba(part)
        classifier_p = classifier_probabilities(classifier, part)
        hybrid_p = weight*dc_p + (1-weight)*classifier_p
        dc_h, dc_a = dc.predict_rates(part)
        reg_h = np.maximum(.05, regressors['home'].predict(part[FEATURES])*reg_scales['home'])
        reg_a = np.maximum(.05, regressors['away'].predict(part[FEATURES])*reg_scales['away'])
        reference = train if fold == 'validation' else validation
        constant_p = np.tile(np.bincount(labels(reference), minlength=3)/len(reference), (len(part), 1))
        all_p = {'dixon_coles': dc_p, 'xgb_classifier': classifier_p, 'hybrid': hybrid_p,
                 'xgb_regressor': outcome_probabilities(reg_h, reg_a), 'constant_baseline': constant_p}
        probabilities_by_fold[fold] = all_p
        for name, p in all_p.items():
            metrics = outcome_metrics(part, p)
            if name == 'dixon_coles':
                metrics.update(score_metrics(part, dc_h, dc_a, dc.rho))
            elif name == 'hybrid':
                metrics.update(score_metrics(part, dc_h, dc_a, dc.rho, p))
            elif name == 'xgb_regressor':
                metrics.update(score_metrics(part, reg_h, reg_a))
            elif name == 'constant_baseline':
                metrics['home_mae'] = float(np.abs(part.FTHG-reference.FTHG.median()).mean())
                metrics['away_mae'] = float(np.abs(part.FTAG-reference.FTAG.median()).mean())
            report['models'].setdefault(name, {})[fold] = metrics
            if fold == 'test':
                report['models'][name]['test_by_season'] = {
                    str(season): outcome_metrics(part[part.Season == season], p[part.Season.to_numpy() == season])
                    for season in sorted(part.Season.unique())}
            rows = part[['Date', 'Season', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG']].copy()
            rows['fold'], rows['model'] = fold, name
            for i, outcome in enumerate(OUTCOME_NAMES):
                rows[f'p_{outcome}'] = p[:, i]
            saved_predictions.append(rows)
    report['test_hybrid_minus_dc'] = paired_brier_difference(
        test, probabilities_by_fold['test']['hybrid'], probabilities_by_fold['test']['dixon_coles'])
    report['test_hybrid_minus_xgb_regressor'] = paired_brier_difference(
        test, probabilities_by_fold['test']['hybrid'], probabilities_by_fold['test']['xgb_regressor'])
    report['validation_winner'] = min(report['models'], key=lambda name: report['models'][name]['validation']['outcome_brier'])
    production = frame[frame.Season >= 2016]
    final_dc = DixonColesModel(dc.half_life_years, dc.regularization).fit(production)
    final_dc.save(output_dir / 'UCL_dixon_coles_model.json')
    final_classifier = make_classifier(classifier_depth)
    final_classifier.fit(production[CLASSIFIER_FEATURES], labels(production),
                         model__sample_weight=recency_weights(production, 2.0))
    joblib.dump(final_classifier, output_dir / 'UCL_outcome_classifier.pkl')
    report['production_refit'] = {'matches': len(production), 'first_match': str(production.Date.min()),
                                 'last_match': str(production.Date.max()), 'dc_fit': final_dc.fit_info}
    report['production_dc_parameters'] = {'rho': final_dc.rho, 'home_advantage_log': final_dc.home_advantage,
                                         'home_goal_multiplier': float(np.exp(final_dc.home_advantage))}
    report['versions'] = {name: __import__(name).__version__ for name in ['numpy', 'pandas', 'scipy', 'sklearn', 'xgboost']}
    (output_dir/'dixon_coles_report.json').write_text(json.dumps(report, indent=2, allow_nan=False)+'\n')
    (output_dir/'ucl_hybrid_config.json').write_text(json.dumps({
        'dc_weight': weight, 'classifier_weight': 1-weight, 'outcome_order': OUTCOME_NAMES,
        'last_match': str(production.Date.max()), 'validation_winner': report['validation_winner'],
        'classifier_features': CLASSIFIER_FEATURES}, indent=2)+'\n')
    pd.concat(saved_predictions, ignore_index=True).to_csv(output_dir/'dixon_coles_predictions.csv', index=False)
    frame.to_csv(output_dir/'UCL_dixon_coles_features.csv', index=False)
    report['prepared_data_sha256'] = hashlib.sha256((output_dir/'UCL_dixon_coles_features.csv').read_bytes()).hexdigest()
    (output_dir/'dixon_coles_report.json').write_text(json.dumps(report, indent=2, allow_nan=False)+'\n')
    print(pd.DataFrame({name: result['test'] for name, result in report['models'].items()}).T[
        ['outcome_brier', 'outcome_log_loss', 'outcome_accuracy', 'home_mae', 'away_mae', 'home_win_bias']].to_string())
    print('Validation-selected blend:', report['selected'])
    print('Validation winner:', report['validation_winner'])
    from generate_dixon_coles_notebook import write_markdown
    write_markdown(report)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--as-of', type=date.fromisoformat, default=date(2026, 10, 19))
    args = parser.parse_args()
    run_benchmark(args.as_of)
