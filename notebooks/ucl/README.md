# UEFA Champions League expected-goals prediction

The default XGBoost route now uses **one shared team-goals model**, trained on
7,146 completed matches through **14 October 2026** (data snapshot as of
22 October 2026). Each fixture supplies two examples: one team's goals against
the other, and the reverse. Production fitting therefore uses 14,292 team rows.

The model receives:

```text
Team, Opponent,
Team_GoalsScored_Last5, Team_GoalsConceded_Last5,
Opponent_GoalsScored_Last5, Opponent_GoalsConceded_Last5,
Venue
```

`Venue` is the actual stadium/location, shared by both predictions. There is no
home/away feature, separate scoring model, or separate venue calibration factor.
Swapping teams and their form at the same stadium swaps expected goals and win
probabilities exactly. Stadium/team interactions can still learn location effects;
this architecture does not guarantee zero aggregate prediction bias.

## Form, venues, and training

Form uses each team's last five UCL games **across all venues**, within 365 days,
shrunk toward the earlier tournament goal mean with prior weight 3. Same-day,
current-match and future results never enter those form features. Missing team
history uses that earlier mean. Training weights have an eight-year half-life.

Stadiums are joined by exact date and normalized fixture identity. They are never
inferred from the nominal home team. The pinned metadata covers **5,479 of 7,146**
fixtures, including **all 189 validation and 225 test fixtures**, and 382 normalized
stadium names. Missing stadiums use a learned missing category; unseen stadiums
activate no stadium category. See [venue provenance](data/venues/sources.json).

Historical stadium records come from
[CharlieGnomo's UEFA data archive](https://github.com/CharlieGnomo/champions_uefa_data)
(Apache 2.0; license retained in `data/venues/LICENSE-uefa-data`). Recent records
come from [Fixture Download](https://fixturedownload.com/results/champions-league-2024).
Only stadium metadata is imported; scores, attendance and other post-match fields
from these sources are excluded from training inputs.

The existing audited results remain authoritative: modern 2016–25 regulation-time
scores exclude extra time and shootouts, and delayed August 2020 dates are corrected.
The 2025–26 snapshot contains 189 matches and 2026–27 contains 36 completed games.
Unplayed fixtures are excluded. The original historical CSV remains unchanged.

Fixtures are split before expanding team rows:

- Training: 6,732 matches through 2023–24.
- Calibration: 189 matches in 2024–25.
- Test: 225 matches in 2025–26 and the available 2026–27 results.
- Production: refit on all 7,146 completed matches after evaluation.

One pooled validation goals/predicted-goals ratio (**1.142589**) calibrates both
teams. There is no correction targeting the home-win rate. Test seasons have
already been inspected, so these comparisons are exploratory.

## Evaluation

The earlier pair's evaluation is retained in
[output/legacy_pair_training_report.json](output/legacy_pair_training_report.json).
Both evaluations use the same corrected results and chronological fixture split;
the shared model additionally receives stadium metadata.

| Metric | Shared model with stadium | Earlier home/away pair |
|---|---:|---:|
| Validation outcome Brier, lower is better | 0.5503 | 0.5487 |
| Test outcome Brier, lower is better | 0.5824 | 0.5718 |
| Test home-goal MAE | 1.2261 | 1.2237 |
| Test away-goal MAE | 1.1005 | 1.0564 |
| Mean test home-win probability | 39.29% | 51.23% |
| Observed test home-win frequency | 51.11% | 51.11% |
| Test home-win bias | −11.82 pp | +0.12 pp |

The shared architecture implements the requested position symmetry, but **does
not improve measured accuracy** in this experiment. Removing the home/away input
also removes information about real home advantage. Stadium labels alone have
not recovered that effect adequately. No score caps or home penalties are applied.
[training_report.json](training_report.json) records calibration, metrics, source
hashes, venue coverage and the production fitting cutoff.

## Inference

```python
from ucl_prediction import predict_ucl_match

result = predict_ucl_match(
    home_team="Real Madrid", away_team="Manchester City",
    h_scored=2.4, h_conceded=1.0, a_scored=2.2, a_conceded=0.8,
    venue="Estadio Santiago Bernabéu",
)
```

Existing home/away parameter names and response keys remain compatible; they
identify the two fixture positions. Both teams use the same saved regressor.
`venue` is optional. Pass actual match stadium metadata, including at neutral
venues; do not substitute the nominal host's current ground. `venuelist.pkl`
contains the supported normalized names. `venue_known` reports recognition.
The `neutral` flag does not alter shared-model predictions.

Form inputs must be **goals per match over the last five games across all venues**,
not five-game totals or home-only/away-only form. Missing or invalid form retains
the existing empirical fallback and is identified by `form_used.is_fallback`.
Domestic form differs from the UCL-form training distribution. Optional domestic
league multipliers remain existing, unvalidated input heuristics applied equally
to either position; omitted league keys leave scoring form unchanged.

The model predicts goal counts from final scores; these are expected match goals,
not a shot-based xG model. A normalized 10×10 Poisson grid supplies outcome
probabilities. Displayed scores round expected goals and need not be the modal
score. Probabilities can differ from 100% by display rounding.

## Reproduce and release

```bash
python -m pip install -r requirements-ucl.txt
python build_ucl_venues.py
python generate_ucl_notebooks.py --execute
python -m unittest -v test_ucl_training.py test_ucl_inference.py test_dixon_coles.py
python package_ucl_release.py
```

The venue builder uses pinned files in `data/venues/` and records their URLs and
hashes. `train_ucl.py --as-of YYYY-MM-DD` trains the same shared pipeline.
`--refresh` updates the two latest result snapshots from OpenFootball; it does
not refresh stadium metadata. Optional `--results-csv` supplies completed results
in the existing raw schema plus optional `Venue`. Explicit venues override the
sidecar. Newly added fixtures without venue records remain unknown.

[UCL_xgb_model.ipynb](UCL_xgb_model.ipynb) is executed and demonstrates training,
inference, and the team-swap check. `teamlist.pkl` contains 480 canonical teams
recognized in both Team and Opponent encoder columns of the shared production fit.

Ship `UCL_expected_goals_model.pkl`, the team/venue lists, and the runtime modules
listed in [DEPLOYMENT.md](DEPLOYMENT.md). The service never falls back to the old
home/away artifacts. `ucl_deployment/` contains the updated local release bundle;
`release_manifest.json` records its hashes. **No live deployment was performed.**
The deployed wrapper still needs to supply overall form and the actual stadium.

<!-- DIXON_COLES_REPORT_START -->
## Earlier Dixon–Coles/classifier experiment

[DIXON_COLES.md](DIXON_COLES.md) and its notebook retain the earlier experiment
against the venue-specific regression pair. Those comparisons do not evaluate
the new shared model. The optional `model_type="dixon_coles"` and `"hybrid"`
routes retain their existing behavior; stadium input is supported by the shared
XGBoost route only.
<!-- DIXON_COLES_REPORT_END -->
