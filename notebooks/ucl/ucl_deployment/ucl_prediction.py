"""
UEFA Champions League Match Prediction Service
Uses one shared team-goals regressor plus Poisson probabilities for UCL fixtures,
fully compatible with the FastAPI backend and Next.js frontend architecture.
"""

import os
import numpy as np
import pandas as pd
import joblib
from scipy.stats import poisson

from train_ucl import GOAL_MODEL_FILE, canonical_team, predict_goal_pair
from ucl_venues import UNKNOWN_VENUE, canonical_venue

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
# Empirical average goals per match in UCL matches
LEAGUE_FALLBACK_SCORED = 1.40
LEAGUE_FALLBACK_CONCEDED = 1.30
MAX_GOALS = 10  # Poisson goal matrix dimension (0 to 9 goals)

# League-strength hyperparameters: heuristic starting values, not fitted UEFA
# coefficients. Scale each team's scoring form before the shared model.
# England, Spain and Germany are the chosen 1.00 baseline for this adjustment.
DEFAULT_LEAGUE_STRENGTH = 1.00  # Preserve behavior for omitted/unknown leagues
LEAGUE_STRENGTH = {
    "england": 1.00,
    "spain": 1.00,
    "germany": 1.00,
    "italy": 0.95,
    "france": 0.90,
    "portugal": 0.85,
    "netherlands": 0.82,
    "belgium": 0.78,
    "turkey": 0.78,
    "czech-republic": 0.72,
    "greece": 0.70,
    "austria": 0.70,
    "ukraine": 0.68,
    "norway": 0.65,
    "slovakia": 0.60,
    "azerbaijan": 0.55,
}

# ---------------------------------------------------------------------------
# Model loading
# ---------------------------------------------------------------------------
_CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))

# One shared artifact; legacy home/away files are never used as a fallback.
_MODEL_PATH = os.path.join(_CURRENT_DIR, GOAL_MODEL_FILE)
goal_model = joblib.load(_MODEL_PATH)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _safe_parse_form(val: float, fallback: float) -> tuple[float, bool]:
    """Parse form metric with fallback on null, nan, or error."""
    if val is None:
        return fallback, True
    try:
        val_f = float(val)
        if not np.isfinite(val_f) or val_f < 0:
            return fallback, True
        return val_f, False
    except Exception:
        return fallback, True


# ---------------------------------------------------------------------------
# Main Prediction Function
# ---------------------------------------------------------------------------
def predict_ucl_match(
    home_team: str,
    away_team: str,
    h_scored: float = None,
    h_conceded: float = None,
    a_scored: float = None,
    a_conceded: float = None,
    home_league: str = None,
    away_league: str = None,
    *,
    model_type: str = "xgboost",
    neutral: bool = False,
    match_date: str = None,
    venue: str = None,
) -> dict:
    """
    Predict both teams using the same expected-goals regressor.

    Home/away names identify response positions only. Form must include all
    venues; the shared regressor receives no home/away indicator.
    
    Parameters:
    - home_team: Name of Home Team (e.g. 'Real Madrid')
    - away_team: Name of Away Team (e.g. 'Manchester City')
    - h_scored: Recent form average goals scored per match (last 5 games)
    - h_conceded: Recent form average goals conceded per match (last 5 games)
    - a_scored: Recent form average goals scored per match (last 5 games)
    - a_conceded: Recent form average goals conceded per match (last 5 games)
    - home_league / away_league: Actual domestic league keys (e.g. "norway").
      Pass the real club leagues even when model team names are substitutes.
      Omitted/unknown leagues keep the unscaled model prediction.
    - model_type: "xgboost" (shared expected-goals default), "dixon_coles", or "hybrid".
      Alternative DC/hybrid modes use fitted club ratings without heuristic league
      multipliers. In hybrid mode form overrides affect its classifier component.
    - venue: Actual stadium/location, identical for both team predictions. Missing
      stadiums use a learned missing bucket; unseen stadiums have no active
      stadium category. No venue is inferred from a team name.
      Supported on the shared XGBoost route only.
    - neutral / match_date: Venue flag and future fixture date for the alternative models.
      Production Dixon–Coles/hybrid ratings must not be used for past fixtures.
    
    Returns:
    - Dictionary with xg_home, xg_away, home_win_prob, draw_prob, away_win_prob,
      and 10x10 poisson_matrix.
    """
    if model_type in {"dixon_coles", "hybrid"}:
        if venue is not None:
            raise ValueError("Stadium input is supported by the shared XGBoost model only")
        from ucl_hybrid_prediction import predict_ucl_fixture
        return predict_ucl_fixture(
            home_team, away_team, model_type=model_type, neutral=neutral,
            match_date=match_date, h_scored=h_scored, h_conceded=h_conceded,
            a_scored=a_scored, a_conceded=a_conceded,
        )
    if model_type != "xgboost":
        raise ValueError("model_type must be 'xgboost', 'dixon_coles', or 'hybrid'")
    # 1. Resolve form metrics (or use empirical fallbacks)
    h_sc, h_sc_fb = _safe_parse_form(h_scored, LEAGUE_FALLBACK_SCORED)
    h_co, h_co_fb = _safe_parse_form(h_conceded, LEAGUE_FALLBACK_CONCEDED)
    a_sc, a_sc_fb = _safe_parse_form(a_scored, LEAGUE_FALLBACK_SCORED)
    a_co, a_co_fb = _safe_parse_form(a_conceded, LEAGUE_FALLBACK_CONCEDED)

    # Adjust scoring form for domestic league strength before model inference.
    # Keep observed conceding form unchanged; apply no multiplier to model xG.
    home_key = (home_league or "").strip().lower().replace("_", "-").replace(" ", "-")
    away_key = (away_league or "").strip().lower().replace("_", "-").replace(" ", "-")
    h_sc *= LEAGUE_STRENGTH.get(home_key, DEFAULT_LEAGUE_STRENGTH)
    a_sc *= LEAGUE_STRENGTH.get(away_key, DEFAULT_LEAGUE_STRENGTH)

    home_team = canonical_team(home_team)
    away_team = canonical_team(away_team)

    # 2. Build one fixture; perspective conversion is shared with training.
    venue_key = canonical_venue(venue)
    input_data = pd.DataFrame(
        {
            "HomeTeam": [home_team],
            "AwayTeam": [away_team],
            "Home_GoalsScored_Last5": [h_sc],
            "Home_GoalsConceded_Last5": [h_co],
            "Away_GoalsScored_Last5": [a_sc],
            "Away_GoalsConceded_Last5": [a_co],
            "Venue": [venue_key],
        }
    )

    # 3. Same regressor and pooled calibration for both team perspectives.
    home_rates, away_rates = predict_goal_pair(
        goal_model, input_data, getattr(goal_model, "ucl_calibration_scale_", 1.0))
    xg_home, xg_away = float(home_rates[0]), float(away_rates[0])

    # 4. Generate Poisson probability matrix
    home_probs = poisson.pmf(np.arange(MAX_GOALS), xg_home)
    away_probs = poisson.pmf(np.arange(MAX_GOALS), xg_away)
    prob_matrix = np.outer(home_probs, away_probs)
    prob_matrix /= prob_matrix.sum()

    home_win_prob = float(np.sum(np.tril(prob_matrix, -1))) * 100
    draw_prob = float(np.sum(np.diag(prob_matrix))) * 100
    away_win_prob = float(np.sum(np.triu(prob_matrix, 1))) * 100

    # 5. Build standardized response payload
    return {
        "competition": "UEFA Champions League",
        "model_type": "xgboost",
        "model_architecture": "single_team_expected_goals_regressor",
        "venue": None if venue_key == UNKNOWN_VENUE else venue_key,
        "venue_known": venue_key != UNKNOWN_VENUE and venue_key in goal_model.named_steps["preprocessor"].named_transformers_["venue"].categories_[0],
        "home_team": home_team,
        "away_team": away_team,
        "xg_home": round(xg_home, 2),
        "xg_away": round(xg_away, 2),
        "home_win_prob": round(home_win_prob, 1),
        "draw_prob": round(draw_prob, 1),
        "away_win_prob": round(away_win_prob, 1),
        "predicted_score": f"{int(round(xg_home))}-{int(round(xg_away))}",
        "poisson_matrix": [
            [round(float(prob_matrix[h][a]), 4) for a in range(MAX_GOALS)]
            for h in range(MAX_GOALS)
        ],
        "form_used": {
            "home": {
                "scored_last5": round(h_sc, 2),
                "conceded_last5": round(h_co, 2),
                "is_fallback": h_sc_fb or h_co_fb,
            },
            "away": {
                "scored_last5": round(a_sc, 2),
                "conceded_last5": round(a_co, 2),
                "is_fallback": a_sc_fb or a_co_fb,
            },
        },
    }


if __name__ == "__main__":
    print("Testing UCL Prediction Service...\n")
    sample = predict_ucl_match(
        home_team="Real Madrid",
        away_team="Manchester City",
        h_scored=2.40,
        h_conceded=1.00,
        a_scored=2.20,
        a_conceded=0.80,
        home_league="spain",
        away_league="england",
    )
    print(f"Matchup: {sample['home_team']} vs {sample['away_team']}")
    print(f"Expected Goals (xG): {sample['home_team']} {sample['xg_home']} - {sample['xg_away']} {sample['away_team']}")
    print(f"Predicted Score: {sample['predicted_score']}")
    print(f"Probabilities -> Home Win: {sample['home_win_prob']}% | Draw: {sample['draw_prob']}% | Away Win: {sample['away_win_prob']}%")
