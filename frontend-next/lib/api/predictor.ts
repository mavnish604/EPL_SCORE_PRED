import type { League, PredictionResult, UCLDomesticForm } from "@/types/prediction";
import type { Standing } from "@/types/standings";

export const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "").replace(/\/api$/, "");
const API_BASE = `${API_ORIGIN}/api`;

async function fetchJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let errorMsg = `API request failed with status ${response.status}`;
    try {
      const errorJson = await response.json();
      if (errorJson && typeof errorJson === "object" && "detail" in errorJson) {
        errorMsg =
          typeof errorJson.detail === "string"
            ? errorJson.detail
            : JSON.stringify(errorJson.detail);
      }
    } catch {
      try {
        const body = await response.text();
        if (body) errorMsg = body;
      } catch {
        // ignore fallback errors
      }
    }
    throw new Error(errorMsg);
  }

  return response.json() as Promise<T>;
}

export type WithFallbackMeta<T> = T & {
  source?: string | null;
  snapshotAt?: string | null;
};

async function fetchLeagueResource<T>(
  url: string,
  prefix: "X-Standings" | "X-Fixtures",
  signal?: AbortSignal
): Promise<WithFallbackMeta<T>> {
  const response = await fetch(url, {
    cache: "no-store",
    signal,
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    let errorMsg = `API request failed with status ${response.status}`;
    try {
      const errorJson = await response.json();
      if (errorJson && typeof errorJson === "object" && "detail" in errorJson) {
        errorMsg =
          typeof errorJson.detail === "string"
            ? errorJson.detail
            : JSON.stringify(errorJson.detail);
      }
    } catch {
      try {
        const body = await response.text();
        if (body) errorMsg = body;
      } catch {
        // ignore fallback errors
      }
    }
    throw new Error(errorMsg);
  }

  const payload = (await response.json()) as WithFallbackMeta<T>;
  const source = response.headers?.get ? response.headers.get(`${prefix}-Source`) : null;
  const snapshotAt = response.headers?.get ? response.headers.get(`${prefix}-Snapshot-At`) : null;

  if (payload != null && typeof payload === "object") {
    Object.defineProperties(payload, {
      source: { value: source, enumerable: true, writable: true, configurable: true },
      snapshotAt: { value: snapshotAt, enumerable: true, writable: true, configurable: true },
    });
  }

  return payload;
}

export interface LiveFixture {
  home_teams: string;
  away_teams: string;
  home_team_name: string;
  away_team_name: string;
  kickoff_time?: string | null;
  gameweek?: number | null;
}

export function fetchStandings(league: League, predicted: boolean, signal?: AbortSignal): Promise<WithFallbackMeta<Standing[]>> {
  return fetchLeagueResource<Standing[]>(
    `${API_ORIGIN}/${league}/${predicted ? "predicted_table" : "standings"}`,
    "X-Standings",
    signal
  );
}

export function fetchFixtures(league: League, signal?: AbortSignal): Promise<WithFallbackMeta<LiveFixture[]>> {
  return fetchLeagueResource<LiveFixture[]>(
    `${API_ORIGIN}/${league}/get_fixtures`,
    "X-Fixtures",
    signal
  );
}

export async function fetchTeams(league: League = "epl"): Promise<string[]> {
  if (league === "laliga") return (await fetchDomesticTeams("spain")).teams;
  return fetchJson<string[]>(`${API_BASE}/${league}/teams`);
}

export async function fetchDomesticTeams(league: string): Promise<{ league: string; competition_code: string; teams: string[] }> {
  return fetchJson<{ league: string; competition_code: string; teams: string[] }>(
    `${API_BASE}/teams?league=${encodeURIComponent(league)}`
  );
}

interface RawPredictionResponse {
  competition?: string;
  home_team?: string;
  away_team?: string;
  xg_home: number;
  xg_away: number;
  home_win_prob: number;
  draw_prob: number;
  away_win_prob: number;
  predicted_score?: string;
  poisson_matrix: number[][];
  form?: {
    home: { scored: number; conceded: number; is_fallback: boolean };
    away: { scored: number; conceded: number; is_fallback: boolean };
  };
  form_used?: {
    home: { scored_last5: number; conceded_last5: number; is_fallback: boolean };
    away: { scored_last5: number; conceded_last5: number; is_fallback: boolean };
  };
  domestic_form?: UCLDomesticForm;
}

export async function fetchPrediction(
  home_team: string,
  away_team: string,
  league: League = "epl",
  home_league?: string,
  away_league?: string,
  signal?: AbortSignal
): Promise<PredictionResult> {
  const isUcl = league === "ucl";
  const endpoint = isUcl ? `${API_BASE}/ucl/predict` : `${API_BASE}/${league}/predict`;

  const body = isUcl
    ? {
        home_team,
        away_team,
        home_league,
        away_league,
      }
    : {
        home_team,
        away_team,
      };

  const raw = await fetchJson<RawPredictionResponse>(endpoint, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });

  // Normalize form structure between UCL and EPL/LaLiga
  const normalizedForm = {
    home: {
      scored: raw.form?.home?.scored ?? raw.form_used?.home?.scored_last5 ?? 0,
      conceded: raw.form?.home?.conceded ?? raw.form_used?.home?.conceded_last5 ?? 0,
      is_fallback: raw.form?.home?.is_fallback ?? raw.form_used?.home?.is_fallback ?? false,
    },
    away: {
      scored: raw.form?.away?.scored ?? raw.form_used?.away?.scored_last5 ?? 0,
      conceded: raw.form?.away?.conceded ?? raw.form_used?.away?.conceded_last5 ?? 0,
      is_fallback: raw.form?.away?.is_fallback ?? raw.form_used?.away?.is_fallback ?? false,
    },
  };

  return {
    competition: raw.competition,
    home_team: raw.home_team ?? home_team,
    away_team: raw.away_team ?? away_team,
    predicted_score: raw.predicted_score,
    xg_home: raw.xg_home,
    xg_away: raw.xg_away,
    home_win_prob: raw.home_win_prob,
    draw_prob: raw.draw_prob,
    away_win_prob: raw.away_win_prob,
    poisson_matrix: raw.poisson_matrix,
    form: normalizedForm,
    domestic_form: raw.domestic_form,
  };
}

export async function fetchCurrentUser(token: string, signal?: AbortSignal): Promise<{ user_id: string }> {
  if (!token) {
    throw new Error("Please sign in");
  }

  const response = await fetch(`${API_ORIGIN}/me`, {
    cache: "no-store",
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    throw new Error("Session invalid or expired");
  }
  if (response.status === 503) {
    throw new Error("Authentication service unavailable");
  }
  if (!response.ok) {
    throw new Error("Could not load current user");
  }

  return response.json() as Promise<{ user_id: string }>;
}
