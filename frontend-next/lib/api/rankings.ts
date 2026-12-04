import { readAuthSession } from "@/lib/auth";
import { API_ORIGIN } from "./predictor";

export const positions = {
  ST: "Striker", Winger: "Winger", CAM: "Attacking midfielder", CM: "Central midfielder",
  DM: "Defensive midfielder", CB: "Centre-back", FB: "Full-back", WB: "Wing-back", GK: "Goalkeeper",
} as const;
export type Position = keyof typeof positions;
export const defaultSeason = "2026-2027";
export const pageSize = 20;

export interface Player {
  player_id: number;
  player_name: string;
}

export interface StatRecord {
  [metric: string]: string | number | null;
  ranking_id: number;
  team: string;
  competitions: string;
  calculated_score: number | null;
  minutes_played: number | null;
}

export interface Rankings {
  players: (Player & StatRecord)[];
}

export interface SearchResults {
  players: (Player & { teams: string[] })[];
}

export interface PlayerStats extends Player {
  season: string;
  records: (StatRecord & { position: Position })[];
}

export function leaderboardPath(position: Position, season: string, topFive: boolean, offset: number) {
  const params = new URLSearchParams({
    season, include_outside_top_5: String(!topFive),
    // The API count describes the page. One extra row tells us if a next page exists.
    limit: String(pageSize + 1), offset: String(offset),
  });
  return `/rankings/${position}?${params}`;
}

export function cohortPath(position: Position, season: string, topFive = false) {
  const params = new URLSearchParams({ season, include_outside_top_5: String(!topFive) });
  return `/rankings/${position}?${params}`;
}

export function xiLeaderboardPath(position: Position, season: string, topFive = false) {
  const params = new URLSearchParams({
    season,
    include_outside_top_5: String(!topFive),
    limit: "10",
    offset: "0",
  });
  return `/rankings/${position}?${params}`;
}

export function searchPath(query: string) {
  return `/rankings/search?${new URLSearchParams({ q: query.trim(), limit: "20" })}`;
}

export function playerPath(id: number, season: string, position?: Position) {
  const params = new URLSearchParams({ season });
  if (position) params.set("position", position);
  return `/rankings/player/${id}?${params}`;
}

export class RankingsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function getBearerToken(userId: string, signal: AbortSignal, force = false): Promise<string> {
  const { data, error } = await readAuthSession(force);
  signal.throwIfAborted();
  if (error) throw new RankingsError(error.message || "Could not check your session.", error.status);
  if (!data?.session?.token || data.user.id !== userId) {
    throw new RankingsError("Sign in again to view player stats.", 401);
  }
  return data.session.token;
}

async function fetchWithBearer<T>(path: string, token: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${API_ORIGIN}${path}`, {
    signal, cache: "no-store", headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const fallback = response.status === 401 ? "Your session has expired."
      : response.status === 503 ? "The rankings service is temporarily unavailable."
      : `Could not load player data (HTTP ${response.status}).`;
    throw new RankingsError(typeof body?.detail === "string" ? body.detail : fallback, response.status);
  }
  return response.json();
}

async function withSession<T>(userId: string, signal: AbortSignal, load: (token: string) => Promise<T>) {
  const token = await getBearerToken(userId, signal);
  try {
    return await load(token);
  } catch (error) {
    if (!(error instanceof RankingsError) || error.status !== 401) throw error;
    signal.throwIfAborted();
    const renewed = await getBearerToken(userId, signal, true);
    if (renewed === token) throw error;
    return load(renewed);
  }
}

export async function requestRankings<T>(path: string, userId: string, signal: AbortSignal): Promise<T> {
  return withSession(userId, signal, token => fetchWithBearer<T>(path, token, signal));
}

export async function requestEuropeanXI(
  season: string,
  topFive: boolean,
  userId: string,
  signal: AbortSignal,
): Promise<Partial<Record<Position, Rankings["players"]>>> {
  return withSession(userId, signal, async token => {
    const allPositions = Object.keys(positions) as Position[];
    const entries = await Promise.all(
      allPositions.map(async pos => {
        const data = await fetchWithBearer<Rankings>(xiLeaderboardPath(pos, season, topFive), token, signal);
        return [pos, data.players] as const;
      }),
    );
    return Object.fromEntries(entries);
  });
}
