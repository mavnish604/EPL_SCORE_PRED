# Shared UCL model release

The default `model_type="xgboost"` route now loads **one shared expected-goals
regressor**, refitted on 7,146 fixtures / 14,292 team examples through
14 October 2026. Actual stadium is a shared categorical feature; home/away is not
an input. Both predictions use one pooled validation calibration factor.

## Files to deploy together

| File | Purpose |
|---|---|
| `UCL_expected_goals_model.pkl` | Single production regressor and calibration |
| `teamlist.pkl` | 480 names recognized as both Team and Opponent |
| `venuelist.pkl` | 382 normalized stadium names |
| `ucl_prediction.py` | Compatible prediction function and Poisson probabilities |
| `train_ucl.py` | Shared feature conversion and prediction helpers |
| `ucl_venues.py` | Stadium normalization and missing-value policy |
| `requirements-ucl.txt` | Tested dependency versions |

`ucl_deployment/` contains these files, this guide, the training report, and the
release manifest. `python package_ucl_release.py` rebuilds that bundle and its
hashes. The old home/away pair is excluded from the bundle and is never loaded
as a fallback. Original legacy artifacts remain in the source directory for
reference. All runtime modules must stay importable together.

## Wrapper changes

Keep the existing call and response keys. Add the actual stadium using the
optional keyword `venue`, for example `venue="Estadio Santiago Bernabéu"`.
Use supported normalized labels from `venuelist.pkl`; normalization handles case,
accents, punctuation and whitespace. It does not resolve arbitrary stadium
nicknames. Both predictions receive the same stadium, including neutral matches.
Missing venues use a learned missing category; unseen venues activate no stadium
category. `venue_known` indicates whether the input was recognized.

Supply each team's last-five scoring and conceding averages **across all venues**.
Replace any upstream home-only/away-only form selection. Inputs are goals per
match, not five-match totals. League-strength input multipliers remain optional
heuristics. Calibration is already applied once by the service.

Preserve provider-to-model team-name mapping for form retrieval. Refresh the team
endpoint/cache from the new `teamlist.pkl`. Restart workers to unload the old
in-memory pair, then refresh saved frontend prediction snapshots.

## Validation and limitations

All 28 training/inference/DC regression tests pass, including team-swap symmetry
at a fixed stadium. The executed notebook demonstrates the same property.

The shared model has test Brier **0.5824**, versus **0.5718** for the earlier pair
(lower is better), and underpredicts test home wins by **11.82 percentage points**.
It implements the requested architecture; this is not an accuracy improvement.
See `training_report.json` and the source README for evaluation details.

Stadiums cover 5,479 of 7,146 training-history fixtures and every validation/test
fixture. Model results only extend through 14 October 2026 despite the
22 October snapshot date. Training data and venue sources are not needed for
inference; include them only when reproducing training.

DC/hybrid remain separate experiments and require their previous modules,
artifacts and history. They are excluded from this default-runtime bundle.

This release is prepared locally. **No deployment was performed.** The deployed
UCL route is absent from the local backend checkout, so its form selection and
venue forwarding still need integration when deploying.
