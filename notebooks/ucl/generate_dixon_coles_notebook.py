"""Generate the executed DC/hybrid notebook and maintain its Markdown explanation."""
import argparse
import contextlib
import io
import json
from pathlib import Path
import re
import nbformat as nbf

ROOT = Path(__file__).resolve().parent
NAMES = {'dixon_coles': 'Dixon–Coles', 'xgb_classifier': 'XGBoost classifier',
         'hybrid': 'DC + classifier', 'xgb_regressor': 'XGBoost regressors (audit refit)',
         'constant_baseline': 'Constant baseline'}


def metric_table(report, fold):
    lines = ['| Model | Brier ↓ | Log loss ↓ | Accuracy ↑ | Home MAE ↓ | Away MAE ↓ | Home-win bias |',
             '|---|---:|---:|---:|---:|---:|---:|']
    for name, result in report['models'].items():
        m = result[fold]
        h = f"{m['home_mae']:.4f}" if 'home_mae' in m else '—'
        a = f"{m['away_mae']:.4f}" if 'away_mae' in m else '—'
        lines.append(f"| {NAMES[name]} | {m['outcome_brier']:.4f} | {m['outcome_log_loss']:.4f} | "
                     f"{100*m['outcome_accuracy']:.1f}% | {h} | {a} | {100*m['home_win_bias']:+.2f} pp |")
    return '\n'.join(lines)


def write_markdown(report):
    selected = report['selected']
    ci = report['test_hybrid_minus_xgb_regressor']
    parameters = report['production_dc_parameters']
    text = r"""> Historical experiment: the regressor comparisons below use the earlier home/away pair. The default runtime now uses one shared stadium-aware model; see README.md for its evaluation.

# UCL Dixon–Coles and XGBoost-classifier experiment

This explanation is maintained from actual run results by
`generate_dixon_coles_notebook.py`. Every benchmark run refreshes it.
The companion [executed notebook](UCL_dixon_coles_hybrid.ipynb) reproduces the
data audit, training, selection, comparison, ratings and inference.
As of **{{AS_OF}}**; completed results through **{{LAST_RESULT}}**.

## What was implemented

Three candidates were added: Dixon–Coles, an XGBoost H/D/A classifier, and their
probability blend. The benchmark also refits the earlier goal-regression design
on corrected input data. The optimized XGBoost production pair has also been
refitted on these audited sources and remains the default. DC and the classifier
are separately refitted on all **{{PRODUCTION_N}}**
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

The production fit has `rho = {{RHO}}` and home coefficient `{{HOME_LOG}}`:
an otherwise identical home team gets an expected-goal multiplier of
**{{HOME_MULT}}**. Neutral venues remove this learned multiplier.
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
The selected blend is **{{DC_WEIGHT}}% DC / {{CLF_WEIGHT}}% classifier**.

## Data audit and pre-match features

The archive contains {{ARCHIVE_N}} matches: {{SEASON_2025_N}} from 2025–26 and
{{SEASON_2026_N}} from partial 2026–27.
The new fits use {{PRODUCTION_N}} modern matches from 2016–17 onward. The older archive
remains available to the regressor reference and causal tournament-form prior.

The audit corrected **{{DATE_FIXES}} dates** and **{{SCORE_FIXES}} modern scores**:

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
| DC/classifier training | {{DC_SPLIT}} |
| Regressor reference training | {{REG_SPLIT}} |
| Validation | {{VALIDATION_SPLIT}} |
| Test | {{TEST_SPLIT}} |

DC searches half-lives 0.5, 1, 2, 4 years and penalties 2, 8 (eight fits).
Selected settings: **{{HALF_LIFE}}-year half-life**, **{{PENALTY}} penalty**;
classifier depth **{{DEPTH}}**. All choices and blend weights use validation only.
The regressor keeps its previous tree settings and validation-fitted calibration,
but is refitted on the corrected input data.
Training scopes differ, so this compares complete pipelines, not algorithms with
every input held equal.

**Test seasons have already been examined in earlier work.** This comparison is
exploratory, not a fresh final confirmation. Future prospective fixtures or a
predeclared rolling-origin study are needed before claiming dependable improvement.

### Validation

{{VALIDATION_TABLE}}

Validation winner: **{{WINNER}}**. These are selection metrics and are optimistic.

### Later test fixtures

{{TEST_TABLE}}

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

The hybrid-minus-regressor test Brier difference is **{{BRIER_DIFFERENCE}}**;
the paired-fixture bootstrap 95% interval is **[{{CI_LOW}}, {{CI_HIGH}}]**.
Negative favours the hybrid. {{INTERVAL_NOTE}} Resampling individual fixtures
ignores their dependence. This comparison does not prove general superiority.
Probability accuracy, home-win calibration and goal MAE must be assessed separately.
An away preference is not a solution to a home preference. {{DEFAULT_NOTE}}

## Production artifacts and inference

DC and the classifier are refitted on all {{PRODUCTION_N}} modern completed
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

Only {{TEST_N}} later fixtures are tested, including {{SEASON_2026_N}} in 2026–27. UCL observations are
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
"""
    low, high = ci['bootstrap_95_percent_interval']
    substitutions = {
        'AS_OF': report['as_of'], 'LAST_RESULT': report['last_result'],
        'PRODUCTION_N': str(report['production_refit']['matches']),
        'ARCHIVE_N': f"{report['archive_matches']:,}",
        'SEASON_2025_N': str(report['season_counts'].get('2025', 0)),
        'SEASON_2026_N': str(report['season_counts'].get('2026', 0)),
        'TEST_N': str(report['models']['hybrid']['test']['matches']),
        'INTERVAL_NOTE': ('The interval includes zero in this run.' if low <= 0 <= high
                          else 'The fixture-bootstrap interval excludes zero in this run.'),
        'DEFAULT_NOTE': ('The regressor won validation, so the default route remains unchanged.'
                         if report['validation_winner'] == 'xgb_regressor'
                         else 'The validation winner is '+NAMES[report['validation_winner']]+
                         '; the legacy default is retained pending prospective assessment.'),
        'DC_WEIGHT': str(round(100*selected['dc_weight'])),
        'CLF_WEIGHT': str(round(100*selected['classifier_weight'])),
        'DATE_FIXES': str(report['date_corrections_applied']),
        'SCORE_FIXES': str(len(report['modern_score_corrections'])),
        'DC_SPLIT': report['split']['dc_classifier_train'],
        'REG_SPLIT': report['split']['regressor_train'],
        'VALIDATION_SPLIT': report['split']['validation'],
        'TEST_SPLIT': report['split']['test'],
        'HALF_LIFE': str(selected['dc_half_life_years']), 'PENALTY': str(selected['dc_regularization']),
        'DEPTH': str(selected['classifier_max_depth']),
        'VALIDATION_TABLE': metric_table(report, 'validation'), 'TEST_TABLE': metric_table(report, 'test'),
        'WINNER': NAMES[report['validation_winner']],
        'BRIER_DIFFERENCE': f"{ci['candidate_minus_reference']:.4f}",
        'CI_LOW': f'{low:.4f}', 'CI_HIGH': f'{high:.4f}',
        'RHO': f"{parameters['rho']:.6f}", 'HOME_LOG': f"{parameters['home_advantage_log']:.6f}",
        'HOME_MULT': f"{parameters['home_goal_multiplier']:.3f}",
    }
    for key, value in substitutions.items():
        text = text.replace('{{'+key+'}}', value)
    if re.search(r'\{\{[A-Z_]+\}\}', text):
        raise ValueError('Unfilled documentation template')
    (ROOT/'DIXON_COLES.md').write_text(text.strip()+'\n')
    readme = ROOT/'README.md'
    block = ('<!-- DIXON_COLES_REPORT_START -->\n'
             '## Earlier Dixon–Coles and classifier experiment\n\n'
             'The [full explanation](DIXON_COLES.md) and [executed notebook](UCL_dixon_coles_hybrid.ipynb) '
             'cover DC, an XGBoost classifier, and their blend. The benchmark and production XGBoost '
             'training now share corrected regulation-time scores and chronology.\n\n'
             f"Selected blend: {round(100*selected['dc_weight'])}% DC / {round(100*selected['classifier_weight'])}% classifier. "
             f"Test Brier: {report['models']['hybrid']['test']['outcome_brier']:.4f}; "
             f"corrected regressor reference: {report['models']['xgb_regressor']['test']['outcome_brier']:.4f}. "
             'These figures compare the earlier home/away pair, not the new shared stadium-aware model. '
             'Use `model_type="dixon_coles"` or `model_type="hybrid"` to select an alternative.\n'
             '<!-- DIXON_COLES_REPORT_END -->\n')
    existing = readme.read_text()
    if '<!-- DIXON_COLES_REPORT_START -->' in existing:
        existing = re.sub(r'<!-- DIXON_COLES_REPORT_START -->.*?<!-- DIXON_COLES_REPORT_END -->\n?',
                          lambda _: block, existing, flags=re.S)
    else:
        first, rest = existing.split('\n', 1)
        existing = first+'\n\n'+block+'\n'+rest.lstrip()
    readme.write_text(existing)


def make_notebook():
    md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell
    nb = nbf.v4.new_notebook()
    nb.cells = [
        md("""# UCL Dixon–Coles + XGBoost classifier

This notebook audits data, fits both components, chooses their blend on validation,
evaluates later fixtures, and saves production refits. See [DIXON_COLES.md](DIXON_COLES.md)
for full equations, settings, assumptions and references. Test seasons have already
been examined in earlier work, so this is exploratory evidence."""),
        code("""from datetime import date
import json
import numpy as np
import pandas as pd
from benchmark_ucl_models import ROOT, prepare_data, run_benchmark
from dixon_coles import DixonColesModel
AS_OF = date(2026, 10, 19)
data = prepare_data(AS_OF)
print(f'{len(data)} archived matches; {len(data[data.Season >= 2016])} modern matches')
print(data.groupby('Season').size().tail().to_string())
print('Date corrections:', data.attrs['date_corrections_applied'])
print(pd.DataFrame(data.attrs['modern_score_corrections'])[
    ['Date', 'HomeTeam', 'AwayTeam', 'FTHG_old', 'FTAG_old', 'FTHG_new', 'FTAG_new']].to_string(index=False))"""),
        md(r"""## Model and likelihood

$$\lambda_H=\exp(b+a_H-d_A+hI_{\mathrm{home}}),\quad
\lambda_A=\exp(b+a_A-d_H).$$

The four-cell correction is $1-\lambda_H\lambda_A\rho$ for 0–0,
$1+\lambda_H\rho$ for 0–1, $1+\lambda_A\rho$ for 1–0 and $1-\rho$ for 1–1.
Weighted negative log likelihood includes L2 rating shrinkage. Ratings are centred;
rho is bounded to keep all pairings valid. Neutral venues remove home advantage.

The classifier uses one-hot teams, four causal form features and venue.
The blend is $wP_{DC}+(1-w)P_{classifier}$. Each score cell is rescaled by the
ratio of blended/DC probability for its outcome, preserving conditional score shape."""),
        md("""## Fit and compare

DC/classifier train on 2016–17 through 2023–24; validation is 2024–25.
Test is 2025–26 plus completed 2026–27. The regressor retains historical training
scope but uses corrected inputs. All candidate selection uses validation only.
After evaluation, new production components are refitted on all modern results."""),
        code("""report = run_benchmark(AS_OF)
print(json.dumps(report['selected'], indent=2))"""),
        md('## Validation search'),
        code("""print(pd.DataFrame(report['dc_candidates'])[
    ['half_life_years', 'regularization', 'validation_brier', 'rho']].to_string(index=False))
print(pd.DataFrame(report['classifier_candidates']).to_string(index=False))
print(pd.DataFrame(report['blend_candidates']).to_string(index=False))
print('Validation winner:', report['validation_winner'])"""),
        md("""## Validation, test and uncertainty

Lower Brier and log loss are better. Goal MAE is in goals per team per match.
The direct classifier defines no goal MAE. Home-win bias compares average
probability with actual frequency. Validation has been used for selection."""),
        code("""for fold in ['validation', 'test']:
    table = pd.DataFrame({name: result[fold] for name, result in report['models'].items()}).T
    print('\\n'+fold.upper())
    print(table[['outcome_brier', 'outcome_log_loss', 'outcome_accuracy',
                 'home_mae', 'away_mae', 'home_win_bias']].to_string())
print(json.dumps(report['test_hybrid_minus_xgb_regressor'], indent=2))
for name in ['dixon_coles', 'xgb_classifier', 'hybrid', 'xgb_regressor']:
    print('\\n'+name)
    print(pd.DataFrame(report['models'][name]['test_by_season']).T[
        ['matches', 'outcome_brier', 'predicted_home_win_rate',
         'observed_home_win_rate', 'home_win_bias']].to_string())"""),
        md("""## Inspect final-fit team strengths

Positive attack means stronger scoring; positive defence suppresses opponents.
This is a parameter inspection, not a held-out ranking. Final-fit ratings include
all modern results and must not be used for historical backtests."""),
        code("""model = DixonColesModel.load(ROOT/'UCL_dixon_coles_model.json')
ratings = pd.DataFrame({'Team': model.teams, 'Attack_log': model.attack, 'Defense_log': model.defense})
print(ratings.sort_values('Attack_log', ascending=False).head(15).to_string(index=False))
print('Home goal multiplier:', float(np.exp(model.home_advantage)))
print('Low-score rho:', model.rho)
print('Optimizer:', model.fit_info)"""),
        md("""## Predict a future fixture

Omitted form comes from prior corrected UCL games; overrides affect the classifier
only. The selected score is the probability-grid mode. Full score-matrix sums
match the H/D/A probabilities. A normalized 10×10 legacy crop is also returned."""),
        code("""from ucl_hybrid_prediction import predict_ucl_fixture, _bundle
_bundle.cache_clear()
for candidate in ['dixon_coles', 'hybrid']:
    prediction = predict_ucl_fixture('Real Madrid', 'Manchester City',
        model_type=candidate, match_date='2026-10-20', neutral=False)
    print(json.dumps({k: v for k, v in prediction.items()
                      if k not in ['score_matrix', 'poisson_matrix']}, indent=2))
    matrix = np.asarray(prediction['score_matrix'])
    print('Matrix mass:', float(matrix.sum()))
    print('Home/draw/away from grid:', float(np.tril(matrix, -1).sum()),
          float(np.trace(matrix)), float(np.triu(matrix, 1).sum()))"""),
        md("""## Interpretation and verification

Probability improvements can accompany worse home-win calibration or goal MAE.
The simple 2–1 baseline remains competitive on goal MAE. The bootstrap interval
ignores fixture dependence, and the test periods have already been examined.
Prospective validation is needed before promotion.

Run `python -m unittest -v test_dixon_coles.py test_ucl_training.py` and
`python test_ucl_inference.py`. The JSON report contains versions, source hashes,
convergence, tuning, score corrections and metrics. Per-fixture probabilities are
saved in the audit CSV. The regressor remains the default because it won validation."""),
    ]
    nb.metadata.kernelspec = {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'}
    nb.metadata.language_info = {'name': 'python'}
    return nb


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--execute', action='store_true')
    args = parser.parse_args()
    notebook = make_notebook()
    if args.execute:
        namespace, count = {}, 0
        for cell in notebook.cells:
            if cell.cell_type != 'code':
                continue
            count += 1
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                exec(compile(cell.source, '<DC notebook>', 'exec'), namespace)
            cell.execution_count = count
            cell.outputs = [nbf.v4.new_output('stream', name='stdout', text=output.getvalue())]
    nbf.validate(notebook)
    nbf.write(notebook, ROOT/'UCL_dixon_coles_hybrid.ipynb')
    if (ROOT/'dixon_coles_report.json').exists():
        write_markdown(json.loads((ROOT/'dixon_coles_report.json').read_text()))
    print('Wrote UCL_dixon_coles_hybrid.ipynb and DIXON_COLES.md')


if __name__ == '__main__':
    main()
