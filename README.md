# lapausa — Football Match Forecasts, xG & Player Rankings

![Python](https://img.shields.io/badge/Python-3.11%2B-blue)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688)
![Next.js](https://img.shields.io/badge/Frontend-Next.js%2016-black)
![React](https://img.shields.io/badge/React-19-61DAFB)
![XGBoost](https://img.shields.io/badge/Model-XGBoost-orange)
![License](https://img.shields.io/badge/License-MIT-green)

**Live App:** [lapausa.live](https://lapausa.live)

A full-stack football analytics and prediction platform powered by **XGBoost** and **Poisson Distribution** — delivering matchweek forecasts, expected goals (xG), projected league tables, live scores, and nine-position player rankings across the **Premier League (EPL)**, **La Liga**, and **UEFA Champions League (UCL)**.

---

## About The Project

**lapausa** (originally started as *EPL Match Predictor AI*) has grown into a multi-competition football intelligence platform built with a decoupled architecture:

- **Frontend (`frontend-next/`)**: A **Next.js 16** (App Router) + **React 19** web application featuring an interactive match predictor, matchweek hub, live scores, projected standings, and a 3D/radar-powered player rankings explorer.
- **Backend & ML (`backend/` & Hugging Face Spaces)**: A **FastAPI** service running XGBoost + Poisson pipelines for match xG and scoreline probabilities. As noted in [`backend/Backend.md`](backend/Backend.md), the full production backend and model artifacts are hosted on Hugging Face Spaces (`https://mavnish604-epl-backend.hf.space`), while `backend/` in this repository houses the FastAPI service for EPL and La Liga.
- **UCL Modeling (`notebooks/ucl/`)**: Training, benchmarking, and deployment scripts/notebooks for the UEFA Champions League shared team-goals XGBoost model (`UCL_expected_goals_model.pkl`) with stadium/venue metadata, plus Dixon–Coles hybrid experiments.

---

## Key Features

- **Multi-Competition Match Predictor** — Switch seamlessly between **Premier League**, **La Liga**, and **UEFA Champions League** to forecast match outcomes and expected goals (xG).
- **Hybrid ML + Poisson Pipeline** — Combines **XGBoost** xG predictions with a **10×10 Poisson probability matrix** to derive Home Win, Draw, Away Win, and exact scoreline probabilities.
- **Live Form & Matchweek Hub** — Pulls live team form (FPL API for EPL, ESPN Sports API for La Liga/European leagues), live matchweek scores (`/api/live-scores`), standings, projected league tables, and upcoming fixtures.
- **Rich Analytics Dashboard** — Animated xG scoreboard, win probability donut & outcome bars, xG comparison bars, Poisson scoreline heatmap, goal distribution chart, recent form cards, and contextual AI insight banners.
- **Player Rankings Explorer (`/rankings`)** — Nine-position player rankings (`ST`, `Winger`, `CAM`, `CM`, `DM`, `CB`, `FB`, `WB`, `GK`), **European XI**, player search, per-90 metrics, head-to-head radar/3D visualizations (`Three.js` + `Recharts`), and automated portrait lookup (`/api/player-portrait`).
- **Authentication & Personalization** — Integrated with **Neon Auth** (`@neon/auth`) for user sessions.
- **Automated Data Pipelines** — Scheduled GitHub Actions workflows keep match databases and player ranking scores up to date.
- **SEO & Analytics Ready** — Configured with OpenGraph/Twitter metadata, JSON-LD structured data, dynamic `sitemap.xml`, `robots.txt`, web manifest, and Vercel Analytics.

---

## Tech Stack

### Frontend (`frontend-next/`)

| Tool | Purpose |
| --- | --- |
| `Next.js 16` / `React 19` | App Router framework & UI runtime |
| `TypeScript` | Type-safe application code |
| `Tailwind CSS v4` | Utility-first styling |
| `shadcn/ui` & `Radix UI` | Accessible UI primitives |
| `Framer Motion` | Animations & micro-interactions |
| `Recharts` | Win probability, goal distribution & comparison charts |
| `Three.js` | 3D radar & player cloud visualizations |
| `Neon Auth` (`@neon/auth`) | Authentication & session management |
| `Vercel Analytics` | Web analytics |

### Backend & ML (`backend/` & `notebooks/ucl/`)

| Tool | Purpose |
| --- | --- |
| `FastAPI` & `Uvicorn` | REST API framework & ASGI server |
| `XGBoost` | Expected goals (xG) regression models |
| `Scikit-Learn` | Preprocessing & modeling pipelines |
| `SciPy` | 10×10 Poisson scoreline probability matrix |
| `Pandas` / `NumPy` | Data processing & feature engineering |
| `Requests` | Live FPL & ESPN Sports API integration |

---

## Repository Structure

```text
EPL_SCORE_PRED/
├── .github/workflows/
│   ├── update-database.yml      # Daily workflow updating EPL, La Liga & UCL databases
│   └── update_rankings.yml      # 6-hourly workflow updating player ranking scores
├── backend/
│   ├── main.py                  # FastAPI app entry point & CORS config
│   ├── routes/predict.py        # /api/epl/* and /api/laliga/* endpoints
│   ├── services/                # Live data fetchers (FPL, ESPN) & XGBoost+Poisson predictors
│   ├── scripts/                 # Data collection scripts (e.g. download_laliga_data.py)
│   ├── Backend.md               # Production backend hosting note
│   ├── requirements.txt         # Python dependencies
│   └── vercel.json              # Vercel Python deployment config
├── frontend-next/
│   ├── app/                     # Next.js App Router pages (/, /rankings) & API routes
│   ├── components/              # Predictor dashboard, rankings explorer, charts, 3D scenes, auth
│   ├── data/                    # Standings snapshots, team logos & portrait caches
│   ├── lib/                     # API clients, auth setup & site metadata
│   ├── scripts/                 # Standings snapshot scripts (snapshot:all, snapshot:ucl)
│   └── package.json             # Frontend dependencies & scripts
└── notebooks/
    └── ucl/                     # UCL XGBoost & Dixon–Coles notebooks, training & deployment
```

---

## How It Works

1. **Competition & Fixture Selection** — Pick **Premier League**, **La Liga**, or **Champions League**, then select a Home and Away team (or jump straight from a matchweek fixture).
2. **Live Form Fetch** — The backend queries live APIs (FPL API for EPL, ESPN Sports API for La Liga) with TTL caching to compute each team's recent goals scored and conceded over their last 5 matches.
3. **xG Prediction** — Form metrics and team/venue features are passed into pre-trained **XGBoost** models to predict Home xG and Away xG.
4. **Poisson Matrix** — The predicted xG values populate a 10×10 `scipy.stats.poisson` probability matrix, deriving exact scoreline likelihoods as well as Home Win, Draw, and Away Win percentages.
5. **Analytics & Rankings** — The Next.js dashboard renders the full prediction breakdown alongside projected tables, live scores, and the 9-position player rankings explorer.

---

## Local Setup

### Prerequisites

- **Python** 3.11+
- **Node.js** 18+

### 1. Clone the repository

```bash
git clone https://github.com/mavnish604/EPL_SCORE_PRED.git
cd EPL_SCORE_PRED
```

### 2. Start the Frontend

```bash
cd frontend-next
npm install
```

Create `frontend-next/.env.local`:

```env
NEXT_PUBLIC_API_URL=https://mavnish604-epl-backend.hf.space
NEXT_PUBLIC_NEON_AUTH_URL=<your-neon-auth-url>
# Optional:
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> To point the frontend at your local FastAPI server instead of Hugging Face Spaces, set `NEXT_PUBLIC_API_URL=http://localhost:8000` (note that the local `backend/` folder exposes EPL & La Liga prediction endpoints, while UCL, standings, and rankings are served by the full hosted backend).

Run the development server:

```bash
npm run dev
```

The app will be live at `http://localhost:3000`.

### 3. Start the Local Backend (Optional)

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

Optional environment variables in `backend/.env`:

```env
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
FPL_CACHE_TTL_SECONDS=3600
FOOTBALL_DATA_CACHE_TTL_SECONDS=3600
```

The local API will be available at `http://localhost:8000` (interactive docs at `http://localhost:8000/docs`). Note that `.pkl` model files are not checked into `backend/models/` in this repository.

---

## Automation

Two GitHub Actions workflows in `.github/workflows/` keep production data fresh using `vars.API_BASE_URL` and `secrets.UPDATE_API_KEY`:

- **`update-database.yml`** — Runs daily at `18:30 UTC` (and via manual dispatch) to update `epl`, `laliga`, and `ucl` match databases.
- **`update_rankings.yml`** — Runs every 6 hours (`15 */6 * * *`) to recompute player ranking scores for the active season.

---

*Built by Avnish Mishra — 2025–2026.*
