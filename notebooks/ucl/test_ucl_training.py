"""Regression checks for season ingestion, causal form, and the shared goal model."""

from datetime import date
from pathlib import Path
import unittest

import joblib
import numpy as np
import pandas as pd

from train_ucl import (FORM_COLUMNS, GOAL_FEATURES, GOAL_MODEL_FILE, ROOT, build_features, evaluate,
                       canonical_team, fit_calibration, load_matches, parse_openfootball,
                       supported_teams, team_examples, team_perspective, fit_scale)
from ucl_venues import UNKNOWN_VENUE, attach_venues, canonical_venue


class TrainingTests(unittest.TestCase):
    def test_parse_regulation_scores_and_skip_unplayed_or_future(self):
        source = '''▪ Finals, Final
  Sat May 30 2026
    18:00 Paris Saint-Germain FC (FRA) v Arsenal FC (ENG) 4-3 pen. 1-1 a.e.t. (1-1, 0-1)
  Sun May 31
    21:00 Arsenal FC (ENG) v Chelsea FC (ENG)
  Mon Jun 1
    21:00 Arsenal FC (ENG) v Chelsea FC (ENG) 8-0
'''
        matches = parse_openfootball(source, 2025, date(2026, 5, 31))
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches.iloc[0][['HomeTeam', 'AwayTeam', 'FTHG', 'FTAG', 'FTR']].tolist(),
                         ['Paris SG', 'Arsenal', 1, 1, 'D'])

    def test_year_rollover(self):
        source = '''▪ League, Matchday 8
  Wed Jan 28
    Arsenal FC (ENG) v Chelsea FC (ENG) 2-0
'''
        m = parse_openfootball(source, 2025, date(2026, 10, 19))
        self.assertEqual(m.Date.iloc[0], '2026-01-28')
        self.assertEqual(m.Season.iloc[0], 2025)

    def test_features_ignore_current_later_and_same_day_results(self):
        matches = pd.DataFrame([
            ['2025-09-01', 'A', 'B', 2, 1],
            ['2025-09-01', 'C', 'D', 4, 0],
            ['2025-09-08', 'A', 'C', 1, 1],
            ['2025-09-15', 'B', 'A', 0, 3],
        ], columns=['Date', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG'])
        original = build_features(matches)
        changed = matches.copy()
        changed.loc[2:, ['FTHG', 'FTAG']] = 20
        pd.testing.assert_frame_equal(original.loc[:2, FORM_COLUMNS],
                                      build_features(changed).loc[:2, FORM_COLUMNS])
        np.testing.assert_allclose(original.loc[:1, FORM_COLUMNS].to_numpy(), 1.4)
        # Before match three: tournament mean 7/4, A has scored 2 in one prior game.
        self.assertAlmostEqual(original.Home_GoalsScored_Last5.iloc[2], (2 + 3 * 1.75) / 4)
        pd.testing.assert_frame_equal(original.loc[:2, FORM_COLUMNS],
                                      build_features(matches.iloc[:3])[FORM_COLUMNS])

    def test_old_form_expires(self):
        matches = pd.DataFrame([
            ['2024-09-01', 'A', 'B', 6, 0], ['2026-09-02', 'A', 'C', 1, 1]
        ], columns=['Date', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG'])
        result = build_features(matches)
        np.testing.assert_allclose(result.loc[1, FORM_COLUMNS].to_numpy(dtype=float), 3.0)

    def test_new_season_coverage_and_idempotency(self):
        first = load_matches(date(2026, 10, 19))
        second = load_matches(date(2026, 10, 19))
        pd.testing.assert_frame_equal(first, second)
        self.assertEqual(len(first[first.Season == 2025]), 189)
        self.assertEqual(len(first[first.Season == 2026]), 36)
        self.assertEqual(first.Date.max(), '2026-10-14')
        self.assertFalse(first.duplicated(['Date', 'HomeTeam', 'AwayTeam']).any())
        cutoff = load_matches(date(2026, 9, 30))
        self.assertEqual(len(cutoff[cutoff.Season == 2026]), 18)

    def test_calibration_uses_validation_and_reduces_its_brier(self):
        val = pd.DataFrame({'FTHG': [0, 1, 2, 0, 1, 2], 'FTAG': [2, 2, 1, 1, 0, 0]})
        home, away = np.full(6, 3.0), np.full(6, 0.5)
        scales, selection = fit_calibration(val, home, away)
        self.assertGreater(scales['home'], 0)
        self.assertGreater(scales['away'], 0)
        corrected = evaluate(val, home * scales['home'], away * scales['away'])
        self.assertLess(corrected['outcome_brier'], evaluate(val, home, away)['outcome_brier'])
        self.assertLessEqual(corrected['outcome_brier'], selection['validation_brier_candidates']['uncalibrated'])
        self.assertLessEqual(abs(corrected['home_win_bias']), abs(evaluate(val, home, away)['home_win_bias']))

    def test_perspectives_reverse_inputs_targets_and_keep_the_same_stadium(self):
        frame = pd.DataFrame([{
            'Date': '2026-10-14', 'HomeTeam': 'A', 'AwayTeam': 'B',
            'Home_GoalsScored_Last5': 2.0, 'Home_GoalsConceded_Last5': 0.5,
            'Away_GoalsScored_Last5': 1.0, 'Away_GoalsConceded_Last5': 1.5,
            'Venue': 'Wembley Stadium', 'FTHG': 3, 'FTAG': 1}])
        inputs, targets, weights = team_examples(frame)
        self.assertEqual(list(inputs.columns), GOAL_FEATURES)
        self.assertEqual(inputs.iloc[0].tolist(), ['A', 'B', 2.0, 0.5, 1.0, 1.5, 'wembley stadium'])
        self.assertEqual(inputs.iloc[1].tolist(), ['B', 'A', 1.0, 1.5, 2.0, 0.5, 'wembley stadium'])
        np.testing.assert_array_equal(targets, [3, 1])
        np.testing.assert_array_equal(weights, [1.0, 1.0])
        self.assertEqual(team_perspective(frame.drop(columns='Venue'), 'home').Venue.iloc[0], UNKNOWN_VENUE)

    def test_pooled_scale_does_not_distinguish_home_from_away(self):
        actual = np.array([3, 1, 0, 2])
        predicted = np.array([2.0, 1.0, 1.0, 1.0])
        self.assertEqual(fit_scale(actual, predicted), 1.2)
        self.assertEqual(fit_scale(actual[[2, 3, 0, 1]], predicted[[2, 3, 0, 1]]), 1.2)

    def test_venue_join_is_fixture_specific_and_preserves_explicit_overrides(self):
        import tempfile
        matches = pd.DataFrame({'Date': ['2026-01-01', '2026-01-08', '2026-01-15'],
                                'HomeTeam': ['A'] * 3, 'AwayTeam': ['B'] * 3,
                                'Venue': [None, None, 'Other Stadium']})
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'venues.csv'
            matches.iloc[[0]].assign(Venue='Neutral Arena').to_csv(path, index=False)
            result = attach_venues(matches, path)
            self.assertEqual(result.Venue.tolist(), ['neutral arena', UNKNOWN_VENUE, 'other stadium'])
            doubled = pd.concat([matches.iloc[[0]], matches.iloc[[0]]])
            doubled.to_csv(path, index=False)
            with self.assertRaisesRegex(ValueError, 'Duplicate fixture'):
                attach_venues(matches, path)

    def test_shared_production_artifact_and_vocabulary(self):
        model = joblib.load(ROOT / GOAL_MODEL_FILE)
        self.assertEqual(model.ucl_training_last_match_, '2026-10-14')
        self.assertEqual(model.ucl_training_matches_, 7146)
        self.assertEqual(model.ucl_training_team_rows_, 14292)
        self.assertEqual(model.ucl_model_schema_, 'team_opponent_form_stadium_v1')
        self.assertEqual(list(model.feature_names_in_), GOAL_FEATURES)
        self.assertTrue(np.isfinite(model.ucl_calibration_scale_))
        self.assertGreater(model.ucl_calibration_scale_, 0)
        teams = joblib.load(ROOT / 'teamlist.pkl')
        self.assertEqual(teams, supported_teams([model]))
        self.assertEqual(teams, sorted(set(teams)))
        self.assertTrue(all(team == canonical_team(team) for team in teams))
        for team in ['RB Leipzig', 'Real Madrid', 'Sabah', 'Como', 'Bodo/Glimt']:
            self.assertIn(team, teams)
        encoder = model.named_steps['preprocessor'].named_transformers_['cat']
        self.assertTrue((encoder.transform(pd.DataFrame({'Team': teams, 'Opponent': teams})) >= 0).all())
        venues = joblib.load(ROOT / 'venuelist.pkl')
        self.assertTrue(venues)
        self.assertEqual(venues, sorted(set(venues)))
        self.assertTrue(all(venue == canonical_venue(venue) for venue in venues))
        latest = load_matches(date(2026, 10, 22))
        self.assertGreater(latest.Venue.ne(UNKNOWN_VENUE).sum(), 0)
        current = latest[latest.Season == 2026]
        self.assertTrue((set(current.HomeTeam) | set(current.AwayTeam)) <= set(teams))

    def test_training_loader_uses_the_audited_modern_sources(self):
        frame = load_matches(date(2026, 10, 19))
        delayed = frame[frame.Season == 2019]
        self.assertEqual(delayed.Date.max(), '2020-08-23')
        row = frame[(frame.Date == '2024-04-17') & (frame.HomeTeam == 'Manchester City')].iloc[0]
        self.assertEqual((row.FTHG, row.FTAG, row.FTR), (1, 1, 'D'))


if __name__ == '__main__':
    unittest.main()
