"""Math, chronology, and inference checks for Dixon–Coles and its classifier blend."""

from datetime import date
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import pandas as pd
from scipy.optimize._numdiff import approx_derivative

from benchmark_ucl_models import prepare_data
from dixon_coles import DixonColesModel, outcome_probabilities, score_matrix
from train_ucl import FORM_COLUMNS, ROOT, parse_openfootball
from ucl_hybrid_prediction import historical_form, predict_ucl_fixture


class DixonColesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.history = pd.read_csv(ROOT / 'UCL_dixon_coles_features.csv')
        cls.model = DixonColesModel.load(ROOT / 'UCL_dixon_coles_model.json')
        cls.report = json.loads((ROOT / 'dixon_coles_report.json').read_text())

    def test_analytic_likelihood_gradient(self):
        frame = pd.DataFrame({
            'Date': ['2023-09-01', '2023-09-08', '2023-09-15', '2023-09-22'],
            'Season': [2023]*4, 'Round': ['League']*4,
            'HomeTeam': ['A', 'B', 'A', 'B'], 'AwayTeam': ['B', 'A', 'B', 'A'],
            'FTHG': [0, 0, 1, 1], 'FTAG': [0, 1, 0, 1],
        })
        model = DixonColesModel()
        data = model._training_data(frame)
        for raw_rho in [-0.3, 0.3]:
            parameters = np.array([0.1, -0.1, 0.2, -0.2, 0.2, 0.1, raw_rho])
            _, analytic = model._objective(parameters, data)
            numeric = approx_derivative(lambda p: model._objective(p, data)[0],
                                        parameters, method='3-point').ravel()
            np.testing.assert_allclose(analytic, numeric, atol=1e-6, rtol=1e-5)

    def test_score_grid_and_exact_outcome_probabilities_agree(self):
        for rho in [-0.08, 0.0, 0.08]:
            matrix = score_matrix(1.8, 1.2, rho)
            self.assertGreaterEqual(matrix.min(), 0)
            self.assertAlmostEqual(float(matrix.sum()), 1.0)
            p = outcome_probabilities(np.array([1.8]), np.array([1.2]), rho)[0]
            np.testing.assert_allclose([np.tril(matrix, -1).sum(), np.trace(matrix),
                                       np.triu(matrix, 1).sum()], p, atol=1e-10)
            goals = np.arange(len(matrix))
            self.assertAlmostEqual(float((matrix*goals[:, None]).sum()), 1.8, places=8)
            self.assertAlmostEqual(float((matrix*goals[None, :]).sum()), 1.2, places=8)

    def test_hybrid_preserves_conditional_score_shapes(self):
        target = np.array([0.25, 0.4, 0.35])
        base = score_matrix(1.8, 1.2, -0.08)
        mixed = score_matrix(1.8, 1.2, -0.08, target)
        h, a = np.indices(base.shape)
        for i, mask in enumerate([h > a, h == a, h < a]):
            self.assertAlmostEqual(float(mixed[mask].sum()), target[i], places=10)
            np.testing.assert_allclose(mixed[mask]/mixed[mask].sum(),
                                       base[mask]/base[mask].sum(), atol=1e-12)

    def test_neutral_fixture_is_symmetric_and_removes_home_multiplier(self):
        fixture = pd.DataFrame([{'HomeTeam': 'Real Madrid', 'AwayTeam': 'Arsenal', 'Neutral': True}])
        reverse = pd.DataFrame([{'HomeTeam': 'Arsenal', 'AwayTeam': 'Real Madrid', 'Neutral': True}])
        p = self.model.predict_proba(fixture)[0]
        np.testing.assert_allclose(p, self.model.predict_proba(reverse)[0][[2, 1, 0]], atol=1e-12)
        neutral_h, neutral_a = self.model.predict_rates(fixture)
        fixture.Neutral = False
        home_h, home_a = self.model.predict_rates(fixture)
        np.testing.assert_allclose(home_h/neutral_h, np.exp(self.model.home_advantage))
        np.testing.assert_allclose(home_a, neutral_a)

    def test_probabilities_valid_for_every_fitted_pairing_and_unseen_team(self):
        teams = [*self.model.teams, 'Unknown FC']
        fixture = pd.DataFrame([(h, a, neutral) for h in teams for a in teams
                                if h != a for neutral in [False, True]],
                               columns=['HomeTeam', 'AwayTeam', 'Neutral'])
        p = self.model.predict_proba(fixture)
        self.assertTrue(np.isfinite(p).all())
        self.assertGreaterEqual(p.min(), 0)
        np.testing.assert_allclose(p.sum(axis=1), 1, atol=1e-12)

    def test_save_load_keeps_predictions(self):
        fixture = pd.DataFrame([{'HomeTeam': 'Real Madrid', 'AwayTeam': 'Arsenal', 'Neutral': False}])
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'model.json'
            self.model.save(path)
            np.testing.assert_allclose(self.model.predict_proba(fixture),
                                       DixonColesModel.load(path).predict_proba(fixture))

    def test_source_dates_and_regulation_scores(self):
        prepared = prepare_data(date(2026, 10, 19))
        self.assertEqual(prepared.attrs['date_corrections_applied'], 11)
        self.assertEqual(prepared[prepared.Season == 2019].Date.max(), '2020-08-23')
        row = prepared[(prepared.Date == '2024-04-17') & (prepared.HomeTeam == 'Manchester City')].iloc[0]
        self.assertEqual((row.FTHG, row.FTAG, row.FTR), (1, 1, 'D'))
        row = prepared[(prepared.Date == '2025-03-12') & (prepared.HomeTeam == 'Atletico Madrid')].iloc[0]
        self.assertEqual((row.FTHG, row.FTAG, row.FTR), (1, 0, 'H'))
        self.assertTrue(prepared[prepared.Date == '2020-08-23'].Neutral.all())
        source = '▪ Round of 16\n  Wed Mar 11 2020\n    A v B 1-0\n  Fri Aug 7\n    A v C 2-0\n'
        parsed = parse_openfootball(source, 2019, date(2026, 10, 19))
        self.assertEqual(parsed.Date.iloc[-1], '2020-08-07')

    def test_serving_form_matches_causal_training_features(self):
        for day in ['2019-09-17', '2025-09-16', '2026-10-14']:
            row = self.history[self.history.Date == day].iloc[0]
            values = historical_form(self.history, row.HomeTeam, row.AwayTeam, date.fromisoformat(day))
            np.testing.assert_allclose(values, row[FORM_COLUMNS].to_numpy(dtype=float), atol=1e-12)

    def test_blend_was_selected_by_validation(self):
        best = min(self.report['blend_candidates'], key=lambda row: row['validation_brier'])
        self.assertEqual(best['dc_weight'], self.report['selected']['dc_weight'])
        self.assertAlmostEqual(self.report['selected']['dc_weight']+
                               self.report['selected']['classifier_weight'], 1.0)

    def test_inference_probabilities_score_mode_and_guardrails(self):
        for model_type in ['dixon_coles', 'hybrid']:
            result = predict_ucl_fixture('Real Madrid CF', 'Arsenal FC',
                                         model_type=model_type, match_date='2026-10-20')
            matrix = np.array(result['score_matrix'])
            self.assertEqual(result['home_team'], 'Real Madrid')
            self.assertEqual(result['away_team'], 'Arsenal')
            h, a = np.unravel_index(matrix.argmax(), matrix.shape)
            self.assertEqual(result['predicted_score'], f'{h}-{a}')
            np.testing.assert_allclose(np.array(result['poisson_matrix']).shape, [10, 10])
            for key, p in [('home_win_prob', np.tril(matrix, -1).sum()),
                           ('draw_prob', np.trace(matrix)), ('away_win_prob', np.triu(matrix, 1).sum())]:
                self.assertAlmostEqual(result[key], round(float(p)*100, 1))
        with self.assertRaises(ValueError):
            predict_ucl_fixture('Real Madrid', 'Arsenal', match_date='2026-05-01')
        with self.assertRaises(ValueError):
            predict_ucl_fixture('Real Madrid', 'Arsenal', match_date='2026-10-20', h_scored=float('inf'))
        with self.assertRaises(ValueError):
            predict_ucl_fixture('Arsenal', 'Arsenal', match_date='2026-10-20')

    def test_dc_does_not_apply_classifier_form_overrides(self):
        default = predict_ucl_fixture('Real Madrid', 'Arsenal', model_type='dixon_coles', match_date='2026-10-20')
        overridden = predict_ucl_fixture('Real Madrid', 'Arsenal', model_type='dixon_coles',
                                         match_date='2026-10-20', h_scored=10.0)
        self.assertEqual(default['score_matrix'], overridden['score_matrix'])

    def test_existing_service_routes_new_models(self):
        from ucl_prediction import predict_ucl_match
        direct = predict_ucl_fixture('Real Madrid', 'Arsenal', model_type='hybrid',
                                      match_date='2026-10-20', neutral=True)
        routed = predict_ucl_match('Real Madrid', 'Arsenal', model_type='hybrid',
                                   match_date='2026-10-20', neutral=True,
                                   home_league='spain', away_league='england')
        self.assertEqual(direct, routed)


if __name__ == '__main__':
    unittest.main()
