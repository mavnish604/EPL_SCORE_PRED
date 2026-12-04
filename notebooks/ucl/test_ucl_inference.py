"""Shared-model inference, stadium handling, and fixture-order invariance."""

import unittest
from unittest.mock import patch

import joblib
import numpy as np
from scipy.stats import poisson

import ucl_prediction
from train_ucl import GOAL_FEATURES, ROOT
from ucl_prediction import predict_ucl_match
from ucl_venues import UNKNOWN_VENUE


class InferenceTests(unittest.TestCase):
    def test_swap_teams_form_and_leagues_swaps_expected_goals_and_probabilities(self):
        for home, away, venue in [('Real Madrid', 'RB Leipzig', None),
                                  ('Barcelona', 'Paris SG', 'wembley stadium'),
                                  ('Unknown A', 'Unknown B', 'Unseen Stadium')]:
            forward = predict_ucl_match(home, away, 2.4, 0.8, 1.2, 1.6,
                                        'spain', 'france', venue=venue)
            reverse = predict_ucl_match(away, home, 1.2, 1.6, 2.4, 0.8,
                                        'france', 'spain', venue=venue)
            self.assertEqual(forward['xg_home'], reverse['xg_away'])
            self.assertEqual(forward['xg_away'], reverse['xg_home'])
            self.assertEqual(forward['home_win_prob'], reverse['away_win_prob'])
            self.assertEqual(forward['away_win_prob'], reverse['home_win_prob'])
            self.assertEqual(forward['draw_prob'], reverse['draw_prob'])
            np.testing.assert_array_equal(forward['poisson_matrix'], np.array(reverse['poisson_matrix']).T)
            self.assertEqual(forward['predicted_score'], '-'.join(reverse['predicted_score'].split('-')[::-1]))

    def test_missing_form_and_neutral_flag_do_not_create_position_effects(self):
        forward = predict_ucl_match('Real Madrid', 'Arsenal', neutral=True)
        reverse = predict_ucl_match('Arsenal', 'Real Madrid')
        self.assertEqual(forward['xg_home'], reverse['xg_away'])
        self.assertEqual(forward['xg_away'], reverse['xg_home'])
        self.assertTrue(forward['form_used']['home']['is_fallback'])
        self.assertTrue(forward['form_used']['away']['is_fallback'])
        self.assertIsNone(forward['venue'])
        self.assertFalse(forward['venue_known'])

    def test_shared_model_receives_reversed_form_with_identical_stadium(self):
        model = ucl_prediction.goal_model
        with (patch.object(model, 'ucl_calibration_scale_', 1.0),
              patch.object(model, 'predict', return_value=np.array([2.0, 2.0])) as predict):
            for league, strength in ucl_prediction.LEAGUE_STRENGTH.items():
                result = predict_ucl_match('Real Madrid CF', 'Manchester City',
                                           4.0, 1.25, 3.0, 0.75, league, 'england',
                                           venue='Estadio Santiago Bernabéu')
                features = predict.call_args.args[0]
                self.assertEqual(list(features.columns), GOAL_FEATURES)
                self.assertEqual(features.Team.tolist(), ['Real Madrid', 'Manchester City'])
                self.assertEqual(features.Opponent.tolist(), ['Manchester City', 'Real Madrid'])
                np.testing.assert_allclose(features.Team_GoalsScored_Last5, [4.0 * strength, 3.0])
                np.testing.assert_allclose(features.Opponent_GoalsScored_Last5, [3.0, 4.0 * strength])
                np.testing.assert_allclose(features.Team_GoalsConceded_Last5, [1.25, 0.75])
                np.testing.assert_allclose(features.Opponent_GoalsConceded_Last5, [0.75, 1.25])
                self.assertEqual(features.Venue.tolist(), ['estadio santiago bernabeu'] * 2)
                self.assertEqual(result['xg_home'], 2.0)
                self.assertEqual(result['xg_away'], 2.0)
            expected = np.outer(poisson.pmf(np.arange(10), 2.0), poisson.pmf(np.arange(10), 2.0))
            np.testing.assert_allclose(result['poisson_matrix'], np.round(expected / expected.sum(), 4))

    def test_common_calibration_is_applied_once_and_floor_afterwards(self):
        model = ucl_prediction.goal_model
        with (patch.object(model, 'ucl_calibration_scale_', 1.25),
              patch.object(model, 'predict', return_value=np.array([2.0, 1.0]))):
            result = predict_ucl_match('Real Madrid', 'Arsenal')
            self.assertEqual((result['xg_home'], result['xg_away']), (2.5, 1.25))
            self.assertAlmostEqual(sum(result[key] for key in ['home_win_prob', 'draw_prob', 'away_win_prob']), 100, delta=0.11)
        with patch.object(model, 'predict', return_value=np.array([-1.0, 0.0])):
            result = predict_ucl_match('Real Madrid', 'Arsenal')
            self.assertEqual((result['xg_home'], result['xg_away']), (0.05, 0.05))

    def test_invalid_form_falls_back_and_unknown_stadium_is_supported(self):
        model = ucl_prediction.goal_model
        with patch.object(model, 'predict', return_value=np.array([1.0, 1.0])) as predict:
            result = predict_ucl_match('Real Madrid', 'Arsenal', float('inf'), -1, float('nan'), 'invalid')
            self.assertTrue(result['form_used']['home']['is_fallback'])
            self.assertTrue(result['form_used']['away']['is_fallback'])
            features = predict.call_args.args[0]
            self.assertTrue(np.isfinite(features.iloc[:, 2:6].to_numpy(dtype=float)).all())
            self.assertEqual(features.Venue.tolist(), [UNKNOWN_VENUE] * 2)
        result = predict_ucl_match('Real Madrid', 'Arsenal', venue='A completely new stadium')
        self.assertFalse(result['venue_known'])
        self.assertTrue(np.isfinite([result['xg_home'], result['xg_away']]).all())
        venue = joblib.load(ROOT / 'venuelist.pkl')[0]
        self.assertTrue(predict_ucl_match('Real Madrid', 'Arsenal', venue=venue)['venue_known'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
