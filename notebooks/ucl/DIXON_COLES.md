> Historical experiment: the regressor comparisons below use the earlier home/away pair. The default runtime now uses one shared stadium-aware model; see README.md for its evaluation.

# UCL Dixon–Coles and XGBoost-classifier experiment

This explanation is maintained from actual run results by
`generate_dixon_coles_notebook.py`. Every benchmark run refreshes it.
The companion [executed notebook](UCL_dixon_coles_hybrid.ipynb) reproduces the
data audit, training, selection, comparison, ratings and inference.
As of **2026-10-19**; completed results through **2026-10-14**.

## What was implemented

Three candidates were added: Dixon–Coles, an XGBoost H/D/A classifier, and their
probability blend. The benchmark also refits the earlier goal-regression design
on corrected input data. The optimized XGBoost production pair has also been
refitted on these audited sources and remains the default. DC and the classifier
are separately refitted on all **1408**
modern matches, including 2025–26 and the completed portion of 2026–27.

## Dixon–Coles: model, fitting, and home advantage

Each club has attack `a` and defensive-strength `d` ratings. The model also learns
an intercept `b`, home advantage `h`, and low-score dependence `rho`.
Positive defensive strength reduces the opponent's expected scoring:

```text
lambda_home = exp(b + attack_home - defense_away + h * home_venue)
lambda_away = exp(b + attack_away - defense_home)
```

`home_venue` is 0 at a known neutral venue, 1 otherwise. Attack and defence are
each centred to mean zero, identifying their scales alongside the intercept.
These expected goals are statistical means, not shot-based xG.

Multiply independent Poisson score probabilities by the following correction:

| Score | Multiplier |
|---|---|
| 0–0 | `1 - lambda_home * lambda_away * rho` |
| 0–1 | `1 + lambda_home * rho` |
| 1–0 | `1 + lambda_away * rho` |
| 1–1 | `1 - rho` |
| All others | `1` |

Its fitted sign determines whether low-scoring draws increase or decrease.
The correction preserves each team's marginal expected goals. H/D/A probabilities
are evaluated on infinite support using Skellam probabilities plus the four-cell
adjustment; score grids retain all but approximately 1e-12 marginal tail mass.

Training minimizes weighted negative joint score log-likelihood plus
`regularization / 2 * sum(raw_attack² + raw_defense²)`.
Time weights are `0.5 ** (age_years / half_life_years)`, normalized to mean 1.
L2 shrinkage stabilizes sparse clubs; it is our addition to the original model.
SciPy L-BFGS-B uses an analytic gradient; every artifact records convergence.

Conservative rho bounds are derived from the largest possible goal rates across
all fitted pairings, neutral venues and zero-rated unseen teams. A 0.98 safety
factor keeps every correction positive. Raw attack/defence bounds are ±2,
intercept [-1.5, 1.5], home advantage [-0.7, 0.9], and raw rho ±3.
Candidates reaching the raw-rho bound are flagged in the report.
These practical numerical restrictions differ from the original paper.

The production fit has `rho = 0.010259` and home coefficient `0.255465`:
an otherwise identical home team gets an expected-goal multiplier of
**1.291**. Neutral venues remove this learned multiplier.
The evaluation and final-fit rho values may have different signs.

## XGBoost classifier and the hybrid

The classifier uses `objective="multi:softprob"` with outcome order
**home win, draw, away win**. Inputs are one-hot club names, the four causal
UCL form features, and the neutral-venue flag. It does not receive in-sample
Dixon–Coles predictions, avoiding that source of target leakage.

Settings: 250 trees, learning rate 0.03, subsample 0.85, column subsample 0.9,
minimum child weight 8, L2 penalty 8, seed 42, two CPU threads.
Maximum depth is chosen from 2 and 3; time weights have a two-year half-life.

```text
P_blend(outcome) = w * P_DC(outcome) + (1-w) * P_classifier(outcome)
P_hybrid(score) = P_DC(score) * P_blend(outcome_of_score) / P_DC(outcome_of_score)
```

This score reweighting preserves the DC score shape within each outcome while
making score-grid sums agree with the blended H/D/A probabilities. It is our
ensemble construction, not part of the original DC model. Hybrid expected goals
are recomputed from this grid; `predicted_score` is its mode, not rounded means.
Weights are selected from 0, 0.25, 0.5, 0.75 and 1 by validation Brier score.
The selected blend is **50% DC / 50% classifier**.

## Data audit and pre-match features

The archive contains 7,146 matches: 189 from 2025–26 and
36 from partial 2026–27.
The new fits use 1408 modern matches from 2016–17 onward. The older archive
remains available to the regressor reference and causal tournament-form prior.

The audit corrected **11 dates** and **11 modern scores**:

- August 2020 delayed fixtures were dated August 2019.
- Some extra-time totals and shootout tallies had been treated as regulation goals.
- Club aliases such as Frankfurt/Eintracht Frankfurt were standardized.

Manchester City–Real Madrid on 17 April 2024 is now 1–1 for regulation modelling,
not its 3–4 shootout tally. Atlético Madrid–Real Madrid on 12 March 2025 is 1–0,
not the shootout score. Full changed-score rows are recorded in the JSON report.
2016–25 source files are checked in as `data/YYYY-YY-cl.txt` and reparsed.
`data/date_corrections.csv` records the delayed-date audit. The original historical
CSV remains unchanged. Both `UCL_df.csv` and `UCL_dixon_coles_features.csv` now
use the corrected inputs; the latter also carries the neutral-venue column.
Source hashes and the corrected feature-file hash are stored in the report.
The refreshed `training_report.json` describes the corrected production XGBoost fit.

Known finals and the August 2020 Lisbon final-eight are neutral. Other relocated
fixtures, closed stadiums and crowd effects are not fully annotated.

Form is each team's last five UCL games within 365 days, shrunk toward the
tournament mean available before that fixture, using prior weight 3. Same-day
results are unavailable to all fixtures on that date. New/inactive teams use the
earlier mean. No current score or future result appears in a feature.
Inference reconstructs exactly this calculation from saved corrected history.

## Evaluation and selection

| Partition | Coverage |
|---|---|
| DC/classifier training | 2016-17 through 2023-24 (994 matches) |
| Regressor reference training | all seasons through 2023-24 (6732 matches) |
| Validation | 2024-25 (189 matches) |
| Test | 2025-26 and partial 2026-27 (225 matches) |

DC searches half-lives 0.5, 1, 2, 4 years and penalties 2, 8 (eight fits).
Selected settings: **4.0-year half-life**, **8.0 penalty**;
classifier depth **2**. All choices and blend weights use validation only.
The regressor keeps its previous tree settings and validation-fitted calibration,
but is refitted on the corrected input data.
Training scopes differ, so this compares complete pipelines, not algorithms with
every input held equal.

**Test seasons have already been examined in earlier work.** This comparison is
exploratory, not a fresh final confirmation. Future prospective fixtures or a
predeclared rolling-origin study are needed before claiming dependable improvement.

### Validation

| Model | Brier ↓ | Log loss ↓ | Accuracy ↑ | Home MAE ↓ | Away MAE ↓ | Home-win bias |
|---|---:|---:|---:|---:|---:|---:|
| Dixon–Coles | 0.5831 | 0.9836 | 56.1% | 1.1746 | 1.0574 | -6.75 pp |
| XGBoost classifier | 0.5709 | 0.9622 | 58.7% | — | — | -5.42 pp |
| DC + classifier | 0.5585 | 0.9434 | 57.1% | 1.1703 | 1.0377 | -6.08 pp |
| XGBoost regressors (audit refit) | 0.5487 | 0.9263 | 55.6% | 1.2245 | 1.0151 | -0.00 pp |
| Constant baseline | 0.6055 | 1.0024 | 51.3% | 1.2804 | 1.0265 | -6.25 pp |

Validation winner: **XGBoost regressors (audit refit)**. These are selection metrics and are optimistic.

### Later test fixtures

| Model | Brier ↓ | Log loss ↓ | Accuracy ↑ | Home MAE ↓ | Away MAE ↓ | Home-win bias |
|---|---:|---:|---:|---:|---:|---:|
| Dixon–Coles | 0.5653 | 0.9591 | 58.2% | 1.2479 | 1.0353 | -6.82 pp |
| XGBoost classifier | 0.5900 | 0.9866 | 50.2% | — | — | -6.32 pp |
| DC + classifier | 0.5594 | 0.9457 | 57.3% | 1.2445 | 1.0339 | -6.57 pp |
| XGBoost regressors (audit refit) | 0.5718 | 0.9657 | 55.1% | 1.2237 | 1.0564 | +0.12 pp |
| Constant baseline | 0.6078 | 1.0085 | 51.1% | 1.2089 | 1.0711 | +0.21 pp |

Brier is mean summed squared probability error over H/D/A (range 0–2), not a
percentage error. Log loss penalizes confident errors. Accuracy uses the most
probable outcome. MAE is absolute goal error per team per match. Home-win bias is
predicted home-win probability minus observed home-win frequency, in percentage
points. The report also contains score log loss, exact-score-mode accuracy,
five-bin classwise calibration error and per-season test metrics.

The direct classifier does not define goal counts or score probabilities, so
its goal MAE and joint-score log loss are undefined. Constant probabilities and
goal medians come from earlier data: modern training for validation, validation
for test. The table shows how competitive this simple goal baseline remains.

The hybrid-minus-regressor test Brier difference is **-0.0124**;
the paired-fixture bootstrap 95% interval is **[-0.0410, 0.0163]**.
Negative favours the hybrid. The interval includes zero in this run. Resampling individual fixtures
ignores their dependence. This comparison does not prove general superiority.
Probability accuracy, home-win calibration and goal MAE must be assessed separately.
An away preference is not a solution to a home preference. The regressor won validation, so the default route remains unchanged.

## Production artifacts and inference

DC and the classifier are refitted on all 1408 modern completed
matches after evaluation. Test results refer to frozen evaluation fits, not the
final all-data fit. The DC evaluation artifact and per-fixture probabilities are
saved for audit. Refit parameters and package versions are in the report.

```bash
python -m pip install -r requirements-ucl.txt
python benchmark_ucl_models.py --as-of 2026-10-19
python generate_dixon_coles_notebook.py --execute
python -m unittest -v test_dixon_coles.py test_ucl_training.py
python test_ucl_inference.py
```

The notebook reruns training, updates artifacts, and refreshes this explanation.
The benchmark uses checked-in snapshots and does not download new results.
Update snapshots from verified completed results before a later refresh.
Use a notebook kernel with the requirements installed.

```python
from ucl_prediction import predict_ucl_match

result = predict_ucl_match(
    "Real Madrid", "Manchester City",
    model_type="hybrid",  # "dixon_coles" also available; default is "xgboost"
    match_date="2026-10-20",
    neutral=False,
)
print(result["predicted_score"])
print(result["home_win_prob"], result["draw_prob"], result["away_win_prob"])
```

Alternatively use `predict_ucl_fixture` from `ucl_hybrid_prediction`.
Omitted form is reconstructed from saved corrected UCL results. Explicit
`h_scored`, `h_conceded`, `a_scored`, `a_conceded` override classifier inputs only;
pure DC uses its fitted team ratings. Domestic live form differs from UCL form
and is not validated here. Legacy league-strength multipliers are not applied
to the new models; the existing XGBoost route still applies them.

Unseen clubs use zero attack/defence effects and unknown one-hot categories;
the response reports `unknown_teams`. Sparse and unseen clubs remain uncertain.
Production inference rejects dates on/before its last training match to prevent
backtesting with future-fitted ratings. Historical evaluation requires historical fits.

`score_matrix` is the full adaptive score distribution, with home goals on rows.
`poisson_matrix` is its normalized 10×10 crop for legacy consumers;
`poisson_matrix_retained_mass` gives the original crop mass. H/D/A probabilities
use the full distribution, so integrations requiring exact aggregation should
use `score_matrix`. Local inference options are added; no deployment is performed.

## Files and verification

| File | Purpose |
|---|---|
| `dixon_coles.py` | Likelihood, gradients, score probabilities, fitting and JSON persistence |
| `benchmark_ucl_models.py` | Corrected data, selection, comparisons, production refits and audit |
| `ucl_hybrid_prediction.py` | DC/hybrid prediction with matching causal form |
| `UCL_dixon_coles_hybrid.ipynb` | Executed experiment walkthrough |
| `DIXON_COLES.md` | This maintained explanation |
| `UCL_dixon_coles_model.json` | Production ratings, rho, home advantage and convergence |
| `UCL_dixon_coles_evaluation.json` | Frozen DC fit trained before validation/test |
| `UCL_outcome_classifier.pkl` | Production classifier and preprocessing |
| `ucl_hybrid_config.json` | Blend weights, class order, features and cutoff |
| `dixon_coles_report.json` | Full metrics, candidates, corrections, uncertainty, versions, hashes |
| `dixon_coles_predictions.csv` | Every validation/test fixture's outcome probabilities |
| `UCL_dixon_coles_features.csv` | Corrected match targets and causal features |
| `test_dixon_coles.py` | Mathematical, chronology, persistence and inference checks |

Tests cover analytic versus numerical gradients, valid probabilities for every
fitted pairing and unseen teams, normalized score grids, exact H/D/A aggregation,
preserved DC marginal means, hybrid conditional shapes, neutral symmetry,
save/load equivalence, regulation targets, delayed dates, train/serve form parity,
blend-selection provenance, score modes and backtest guards.
Existing training and league-strength inference checks remain in place.

## Limitations

Only 225 later fixtures are tested, including 36 in 2026–27. UCL observations are
sparse and omit domestic matches, injuries, lineups, rest and shot-based xG.
Time weighting does not make the team effects a full dynamic state-space model.
Neutral-venue annotations and older source quality are incomplete.
The 2016 start date and finite search grid are design choices.
The hybrid improves some metrics and worsens others; exact-score reliability is
still limited. Overall calibration does not establish calibration for every club.

## References

- [Dixon and Coles (1997)](https://doi.org/10.1111/1467-9876.00065).
- [Lancaster dissertation: equations and home advantage](https://eprints.lancs.ac.uk/id/eprint/84465/1/2016fouldsphd.pdf).
- [Official XGBoost learning objectives](https://xgboost.readthedocs.io/en/stable/parameter.html#learning-task-parameters).
- [OpenFootball UCL data](https://github.com/openfootball/champions-league).
- [UEFA 2019–20 resumed-fixture schedule](https://www.uefa.com/news/025f-0fda67108b5a-ab24bdc017b7-1000--champions-league-finals-schedule/).
- [UEFA 2026–27 results](https://www.uefa.com/uefachampionsleague/news/02a8-2174c9e9019d-f909a77bd77a-1000/).
