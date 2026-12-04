"""Generate a portable notebook using the shared chronological training pipeline."""
import argparse
import contextlib
import io
from pathlib import Path
import nbformat as nbf

ROOT = Path(__file__).resolve().parent


def make_training_notebook():
    nb = nbf.v4.new_notebook()
    nb.cells = [
        nbf.v4.new_markdown_cell("""# Shared UCL expected-goals model with actual stadium input

The season number is its starting year: 2025 = 2025–26, 2026 = 2026–27.
Use `python train_ucl.py --refresh --as-of YYYY-MM-DD` to fetch newer source files.
The checked-in 2026–27 snapshot covers 36 matches through 14 October 2026.
Unplayed fixtures and penalty-shootout goals are excluded.
Modern 2016–25 snapshots are reparsed to use regulation-time goals and correct
the delayed August 2020 dates. This notebook shares that audited loader with
the Dixon–Coles/classifier benchmark.

Form features use only earlier dates: the last five UCL games within 365 days,
shrunk toward the earlier tournament goal mean with prior weight 3. A new team
uses that earlier mean. These are UCL form estimates; domestic live form is an
approximation, not a statistically identical input distribution.

Each fixture becomes two team-perspective examples after splitting by season.
One Poisson XGBoost regressor learns a team's goals against its current opponent
from both teams' scoring/conceding form and the actual match stadium. There is
no home/away flag. Both perspectives use the same venue and calibration factor.
Swapping teams and form at a fixed stadium swaps the predicted expected goals.

Venue metadata is joined by exact fixture identities using pinned public match
records; missing venues remain unknown. See data/venues/sources.json for coverage
and source hashes. Stadium names can encode location effects without separate
home/away models. No current home-ground lookup is used to invent past venues.

Training uses an eight-year recency half-life. The model fits through 2023–24;
calibration uses pooled team goals from 2024–25 only; testing uses 2025–26 and
available 2026–27 results. Production is then refitted on all completed results.
Test figures refer to the earlier evaluation model, not the all-data refit.
These test seasons have already been inspected, so the comparison is exploratory.
The existing XGBoost hyperparameters are reused; this notebook does not run a new search."""),
        nbf.v4.new_code_cell("""import json
from datetime import date
from train_ucl import ROOT, build_features, load_matches, train_models

matches = load_matches(date(2026, 10, 22))
df = build_features(matches)
matches.to_csv(ROOT / 'UCL_Matches_1970_2027.csv', index=False)
df.to_csv(ROOT / 'UCL_df.csv', index=False)
print(f'{len(df)} completed matches; latest result: {df.Date.max()}')
print(df.groupby('Season').size().tail().to_string())"""),
        nbf.v4.new_code_cell("""report = train_models(df)
print(json.dumps(report['models']['shared'], indent=2))"""),
        nbf.v4.new_code_cell("""import joblib
teams = joblib.load(ROOT / 'teamlist.pkl')
print('Supported canonical teams:', len(teams))
print('RB Leipzig is recognized:', 'RB Leipzig' in teams)
print('Team list source:', report['teamlist']['source'])
print('Training cutoff:', report['last_match'])"""),
        nbf.v4.new_markdown_cell("""## Inference

Use the service so the pooled validation correction stored in the shared model is
applied before calculating scorelines and probabilities. Direct `model.predict`
returns raw expected goals. League-strength heuristics remain a separate input
adjustment and were not fitted or assessed by the calibration evaluation."""),
        nbf.v4.new_code_cell("""import importlib
import ucl_prediction
importlib.reload(ucl_prediction)
result = ucl_prediction.predict_ucl_match(
    'Real Madrid', 'Manchester City', 2.4, 1.0, 2.2, 0.8,
    home_league='spain', away_league='england', venue='Estadio Santiago Bernabéu')
print(json.dumps({k: v for k, v in result.items() if k != 'poisson_matrix'}, indent=2))
reverse = ucl_prediction.predict_ucl_match(
    'Manchester City', 'Real Madrid', 2.2, 0.8, 2.4, 1.0,
    home_league='england', away_league='spain', venue='Estadio Santiago Bernabéu')
assert result['xg_home'] == reverse['xg_away']
assert result['xg_away'] == reverse['xg_home']
print('Team swap check passed at the same stadium.')"""),
    ]
    nb.metadata.kernelspec = {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'}
    nb.metadata.language_info = {'name': 'python'}
    return nb


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--execute', action='store_true', help='Run and capture training and inference outputs')
    args = parser.parse_args()
    nb = make_training_notebook()
    if args.execute:
        namespace = {}
        count = 0
        for cell in nb.cells:
            if cell.cell_type != 'code':
                continue
            count += 1
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                exec(compile(cell.source, '<UCL notebook>', 'exec'), namespace)
            cell.execution_count = count
            cell.outputs = [nbf.v4.new_output('stream', name='stdout', text=output.getvalue())]
    nbf.validate(nb)
    nbf.write(nb, ROOT / 'UCL_xgb_model.ipynb')
    print('Wrote UCL_xgb_model.ipynb')


if __name__ == '__main__':
    main()
