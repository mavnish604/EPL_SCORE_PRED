"""Regularized, time-weighted Dixon–Coles football score model."""

from dataclasses import asdict, dataclass
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import gammaln
from scipy.stats import poisson, skellam

from train_ucl import canonical_team


def neutral_venues(frame):
    """Known finals and the 2020 Lisbon final-eight; other relocations unknown."""
    final = frame.Round.fillna('').str.fullmatch(r'(?i)(?:Finals,\s*)?Final')
    lisbon = frame.Date.between('2020-08-12', '2020-08-23') & frame.Season.eq(2019)
    return (final | lisbon).to_numpy()


def tau_values(home_goals, away_goals, lh, la, rho):
    tau = np.ones_like(np.asarray(lh), dtype=float)
    h, a = np.asarray(home_goals), np.asarray(away_goals)
    tau = np.where((h == 0) & (a == 0), 1 - lh * la * rho, tau)
    tau = np.where((h == 0) & (a == 1), 1 + lh * rho, tau)
    tau = np.where((h == 1) & (a == 0), 1 + la * rho, tau)
    return np.where((h == 1) & (a == 1), 1 - rho, tau)


def outcome_probabilities(lh, la, rho=0.0):
    """Exact infinite-support H/D/A probabilities, including four-cell correction."""
    lh, la = np.asarray(lh), np.asarray(la)
    adjustment = lh * la * rho * np.exp(-lh - la)
    home = skellam.sf(0, lh, la) + adjustment
    away = skellam.cdf(-1, lh, la) + adjustment
    draw = skellam.pmf(0, lh, la) - 2 * adjustment
    return np.column_stack([home, draw, away])


def score_matrix(lh, la, rho=0.0, outcome_probs=None):
    """Adaptive score grid; optional H/D/A reweighting for a coherent hybrid."""
    limit = max(9, int(max(poisson.ppf(1 - 1e-12, lh), poisson.ppf(1 - 1e-12, la))))
    goals = np.arange(limit + 1)
    h, a = goals[:, None], goals[None, :]
    matrix = np.outer(poisson.pmf(goals, lh), poisson.pmf(goals, la))
    matrix *= tau_values(h, a, lh, la, rho)
    if outcome_probs is not None:
        dc_probs = outcome_probabilities(np.array([lh]), np.array([la]), rho)[0]
        groups = np.where(h > a, 0, np.where(h == a, 1, 2))
        matrix *= (np.asarray(outcome_probs) / np.maximum(dc_probs, 1e-15))[groups]
    matrix /= matrix.sum()
    return matrix


@dataclass
class DixonColesModel:
    half_life_years: float = 2.0
    regularization: float = 8.0
    teams: list | None = None
    attack: list | None = None
    defense: list | None = None
    intercept: float = 0.0
    home_advantage: float = 0.0
    rho: float = 0.0
    fit_info: dict | None = None

    @staticmethod
    def _unpack(theta, n):
        attack = theta[:n] - theta[:n].mean()
        defense = theta[n:2*n] - theta[n:2*n].mean()
        intercept, venue, raw_rho = theta[-3:]
        # Safe for every pairing of fitted teams, neutral venues and zero-rated
        # unseen teams. Bounds are conservative and smoothly approached.
        imax, imin = int(np.argmax(attack)), int(np.argmin(defense))
        base_max = intercept + attack[imax] - defense[imin]
        t = np.tanh(raw_rho)
        positive = t >= 0
        if positive:
            log_bound = min(0.0, -2 * base_max - max(venue, 0))
        else:
            log_bound = min(0.0, -base_max - max(venue, 0))
        bound = 0.98 * np.exp(log_bound)
        rho = t * bound
        return attack, defense, intercept, venue, rho, (t, bound, log_bound, imax, imin, positive)

    def _objective(self, theta, data):
        hi, ai, yh, ya, venue_mask, weights, n = data
        attack, defense, intercept, venue, rho, info = self._unpack(theta, n)
        lh = np.exp(intercept + attack[hi] - defense[ai] + venue * venue_mask)
        la = np.exp(intercept + attack[ai] - defense[hi])
        tau = tau_values(yh, ya, lh, la, rho)
        if np.any(tau <= 0):
            raise FloatingPointError('Invalid Dixon–Coles correction')
        logp = yh * np.log(lh) - lh - gammaln(yh + 1) + ya * np.log(la) - la - gammaln(ya + 1) + np.log(tau)
        loss = -np.dot(weights, logp) + 0.5 * self.regularization * np.dot(theta[:2*n], theta[:2*n])
        d_h, d_a, d_rho = np.zeros(len(hi)), np.zeros(len(hi)), np.zeros(len(hi))
        mask = (yh == 0) & (ya == 0)
        d_h[mask] = d_a[mask] = (-lh * la * rho / tau)[mask]
        d_rho[mask] = (-lh * la / tau)[mask]
        mask = (yh == 0) & (ya == 1)
        d_h[mask] = (lh * rho / tau)[mask]
        d_rho[mask] = (lh / tau)[mask]
        mask = (yh == 1) & (ya == 0)
        d_a[mask] = (la * rho / tau)[mask]
        d_rho[mask] = (la / tau)[mask]
        mask = (yh == 1) & (ya == 1)
        d_rho[mask] = -1 / (1 - rho)
        gh, ga = weights * (lh - yh - d_h), weights * (la - ya - d_a)
        grad_attack = np.bincount(hi, gh, minlength=n) + np.bincount(ai, ga, minlength=n)
        grad_defense = -np.bincount(ai, gh, minlength=n) - np.bincount(hi, ga, minlength=n)
        gi, gv, gr = float((gh + ga).sum()), float(np.dot(gh, venue_mask)), float(-np.dot(weights, d_rho))
        t, bound, log_bound, imax, imin, positive = info
        if log_bound < 0:
            factor = 2 if positive else 1
            delta = -gr * rho
            gi += delta * factor
            grad_attack[imax] += delta * factor
            grad_defense[imin] -= delta * factor
            if venue > 0:
                gv += delta
        grad = np.r_[grad_attack - grad_attack.mean(), grad_defense - grad_defense.mean(),
                     gi, gv, gr * bound * (1 - t*t)]
        grad[:2*n] += self.regularization * theta[:2*n]
        return loss / weights.sum(), grad / weights.sum()

    def _training_data(self, frame):
        self.teams = sorted(set(frame.HomeTeam) | set(frame.AwayTeam))
        lookup = {team: i for i, team in enumerate(self.teams)}
        age = (pd.to_datetime(frame.Date).max() - pd.to_datetime(frame.Date)).dt.days.to_numpy() / 365.25
        weights = np.power(0.5, age / self.half_life_years)
        weights /= weights.mean()
        return (frame.HomeTeam.map(lookup).to_numpy(), frame.AwayTeam.map(lookup).to_numpy(),
                frame.FTHG.to_numpy(), frame.FTAG.to_numpy(), (~neutral_venues(frame)).astype(float),
                weights, len(self.teams))

    def fit(self, frame):
        if frame.empty or self.half_life_years <= 0 or self.regularization <= 0:
            raise ValueError('Need results and positive half-life/regularization')
        frame = frame.copy()
        for column in ['HomeTeam', 'AwayTeam']:
            frame[column] = frame[column].map(canonical_team)
        data = self._training_data(frame)
        n = data[-1]
        initial = np.zeros(2*n + 3)
        initial[-3] = np.log(max(0.1, frame.FTAG.mean()))
        initial[-2] = np.log(max(0.1, frame.FTHG.mean()) / max(0.1, frame.FTAG.mean()))
        bounds = [(-2.0, 2.0)] * (2*n) + [(-1.5, 1.5), (-0.7, 0.9), (-3.0, 3.0)]
        result = minimize(self._objective, initial, args=(data,), method='L-BFGS-B', jac=True,
                          bounds=bounds, options={'maxiter': 700, 'ftol': 1e-11, 'gtol': 1e-6})
        if not result.success:
            raise RuntimeError(f'Dixon–Coles optimization failed: {result.message}')
        attack, defense, intercept, venue, rho, _ = self._unpack(result.x, n)
        self.attack, self.defense = attack.tolist(), defense.tolist()
        self.intercept, self.home_advantage, self.rho = float(intercept), float(venue), float(rho)
        self.fit_info = {'matches': len(frame), 'first_match': str(frame.Date.min()),
                         'last_match': str(frame.Date.max()), 'success': bool(result.success),
                         'iterations': int(result.nit), 'objective': float(result.fun),
                         'gradient_max_abs': float(np.max(np.abs(result.jac))),
                         'rho_parameter_at_bound': bool(abs(result.x[-1]) > 2.99)}
        return self

    def predict_rates(self, frame):
        if self.teams is None:
            raise ValueError('Fit or load the model first')
        attack = dict(zip(self.teams, self.attack))
        defense = dict(zip(self.teams, self.defense))
        home = frame.HomeTeam.map(canonical_team)
        away = frame.AwayTeam.map(canonical_team)
        neutral = frame.Neutral.to_numpy(dtype=bool) if 'Neutral' in frame else neutral_venues(frame)
        lh = np.exp(self.intercept + home.map(attack).fillna(0).to_numpy()
                    - away.map(defense).fillna(0).to_numpy() + self.home_advantage * (~neutral))
        la = np.exp(self.intercept + away.map(attack).fillna(0).to_numpy()
                    - home.map(defense).fillna(0).to_numpy())
        return lh, la

    def predict_proba(self, frame):
        return outcome_probabilities(*self.predict_rates(frame), self.rho)

    def save(self, path):
        Path(path).write_text(json.dumps(asdict(self), indent=2, allow_nan=False) + '\n')

    @classmethod
    def load(cls, path):
        return cls(**json.loads(Path(path).read_text()))
