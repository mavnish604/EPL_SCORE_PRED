import { Matrix, EigenvalueDecomposition } from "ml-matrix";
import type { Rankings, StatRecord } from "./api/rankings";
import { metricLabel } from "./playerMetrics";

export type RankedPlayer = Rankings["players"][number];
const metadata = new Set(["ranking_id", "player_id", "season", "team", "position", "role", "player_name", "competitions",
  "minutes_played", "matches_played", "calculated_score", "position_score", "avg_rating", "goals", "assists"]);

export function representatives(rows: RankedPlayer[]) {
  const players = new Map<number, RankedPlayer>();
  for (const row of rows) {
    const old = players.get(row.player_id);
    if (!old || (row.minutes_played ?? 0) > (old.minutes_played ?? 0)) players.set(row.player_id, row);
  }
  return Array.from(players.values());
}

export function roleMetrics(rows: StatRecord[]) {
  const keys = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) {
    if (!metadata.has(key) && typeof row[key] === "number") keys.add(key);
  }
  return Array.from(keys).sort();
}

function isRate(key: string) {
  return key.endsWith("_p90") || key.endsWith("_pct") || key === "goal_conversion_rate";
}

export function measure(row: StatRecord, key: string): number | null {
  const v = row[key];
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (isRate(key)) return v;
  return row.minutes_played && row.minutes_played > 0 ? v * 90 / row.minutes_played : null;
}

export function measureLabel(key: string) {
  const percent = key.endsWith("_pct") || key === "goal_conversion_rate";
  return metricLabel(key) + (percent ? " (%)" : " / 90");
}

export function percentile(value: number, peers: number[]) {
  if (!peers.length) return null;
  return Math.round(100 * peers.reduce((n, p) => n + (p < value ? 1 : p === value ? 0.5 : 0), 0) / peers.length);
}

export function projectPosition(rows: RankedPlayer[]) {
  const all = representatives(rows);
  const columns = roleMetrics(all).flatMap(key => {
    const observed = all.map(row => measure(row, key)).filter((v): v is number => v !== null).sort((a,b) => a-b);
    if (observed.length < 2) return [];
    const lo = observed[Math.floor((observed.length - 1) * 0.02)];
    const hi = observed[Math.ceil((observed.length - 1) * 0.98)];
    const clip = (v: number) => Math.min(hi, Math.max(lo, v));
    const mean = observed.reduce((sum,v) => sum + clip(v), 0) / observed.length;
    const sd = Math.sqrt(observed.reduce((sum,v) => sum + (clip(v)-mean)**2, 0) / observed.length);
    if (sd < 1e-9) return [];
    return [{ key, standardize: (v: number | null) => v === null ? 0 : (clip(v)-mean)/sd }];
  });
  const players = all.filter(row => columns.some(c => measure(row,c.key) !== null));
  if (players.length < 2 || !columns.length) return null;
  const z = new Matrix(players.map(row => columns.map(c => c.standardize(measure(row,c.key)))));
  const eig = new EigenvalueDecomposition(z.transpose().mmul(z), { assumeSymmetric: true });
  const values = eig.realEigenvalues;
  const total = values.reduce((s,v) => s + Math.max(0,v),0);
  const indices = values.map((_,i)=>i).sort((a,b)=>values[b]-values[a]).filter(i=>values[i] > total * 1e-10).slice(0,3);
  if (!indices.length) return null;
  const scores = z.mmul(eig.eigenvectorMatrix);
  return {
    points: players.map((player,i) => ({ player, coords: [0,1,2].map(k => k < indices.length ? scores.get(i,indices[k]) : 0) })),
    variance: indices.map(i => values[i]/total), metrics: columns.map(c => c.key), excluded: all.length - players.length,
  };
}

export type Projection = NonNullable<ReturnType<typeof projectPosition>>;
