"""Package the local shared-model release and regenerate its artifact hashes."""

import hashlib
import json
import platform
import shutil

import joblib

from train_ucl import GOAL_FEATURES, GOAL_MODEL_FILE, ROOT


def package_release():
    report = json.loads((ROOT / 'training_report.json').read_text())
    model = joblib.load(ROOT / GOAL_MODEL_FILE)
    if (model.ucl_feature_data_sha256_ != report['feature_data_sha256']
            or list(model.feature_names_in_) != GOAL_FEATURES):
        raise ValueError('Model and report must come from the same shared-model training run')
    metrics = report['models']['shared']
    files = [GOAL_MODEL_FILE, 'teamlist.pkl', 'venuelist.pkl', 'ucl_prediction.py',
             'train_ucl.py', 'ucl_venues.py', 'requirements-ucl.txt']
    manifest = {
        'recommended_model': 'single shared XGBoost expected-goals regressor',
        'model_type': 'xgboost', 'architecture': report['architecture'],
        'selection': 'requested shared architecture with actual stadium and no home/away feature',
        'features': GOAL_FEATURES,
        'training_matches': model.ucl_training_matches_,
        'training_team_rows': model.ucl_training_team_rows_,
        'training_cutoff': model.ucl_training_last_match_,
        'team_count': report['teamlist']['count'], 'venue_count': report['venue_count'],
        'venue_coverage': report['venue_coverage'],
        'test_brier': metrics['test_after_calibration']['outcome_brier'],
        'validation_brier': metrics['validation_after_calibration']['outcome_brier'],
        'test_home_win_bias': metrics['test_after_calibration']['home_win_bias'],
        'feature_data_sha256': report['feature_data_sha256'],
        'python_tested': platform.python_version(), 'packages': report['versions'],
        'files': {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in files},
        'deployment_performed': False,
        'optional_model_files': 'DC/hybrid experiments retain their previous artifacts; excluded from this default release.',
    }
    (ROOT / 'release_manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    destination = ROOT / 'ucl_deployment'
    destination.mkdir(exist_ok=True)
    # Retire the old pair only from the deployment bundle; preserve originals in ROOT.
    for legacy in ['UCL_optimized_model_home.pkl', 'UCL_optimized_model_away.pkl']:
        (destination / legacy).unlink(missing_ok=True)
    for name in files + ['DEPLOYMENT.md', 'release_manifest.json', 'training_report.json']:
        shutil.copy2(ROOT / name, destination / name)
    print(f'Packaged one shared regressor and {len(files) - 1} supporting files in {destination.name}/')


if __name__ == '__main__':
    package_release()
