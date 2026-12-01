import type { Position } from "@/lib/api/rankings";
import type { RankedPlayer } from "@/lib/positionAnalysis";

export const xiPositions: Position[] = ["ST", "Winger", "CAM", "CM", "DM", "CB", "FB", "WB", "GK"];

export interface XiSlot {
  role: string;
  position: Position;
  player: RankedPlayer;
  rating: number | null;
}

export interface EuropeanXI {
  attack: XiSlot[];
  midfield: XiSlot[];
  defense: XiSlot[];
  goalkeeper: XiSlot | null;
  averageRating: number | null;
}

export function normalizeRating(score: number | null | undefined): number | null {
  return typeof score === "number" && Number.isFinite(score) ? score / 10 : null;
}

export function formatRating(rating: number | null | undefined): string {
  return typeof rating === "number" && Number.isFinite(rating) ? rating.toFixed(1) : "—";
}

function compareCandidates(
  a: { position: Position; player: RankedPlayer },
  b: { position: Position; player: RankedPlayer },
) {
  const scoreDiff = (b.player.calculated_score ?? -1) - (a.player.calculated_score ?? -1);
  if (scoreDiff !== 0) return scoreDiff;
  const minsDiff = (b.player.minutes_played ?? -1) - (a.player.minutes_played ?? -1);
  if (minsDiff !== 0) return minsDiff;
  return a.player.player_name.localeCompare(b.player.player_name);
}

function pickTop(
  sources: { position: Position; rows: RankedPlayer[] }[],
  count: number,
  used: Set<number>,
): { position: Position; player: RankedPlayer }[] {
  const bestByPlayer = new Map<number, { position: Position; player: RankedPlayer }>();
  for (const { position, rows } of sources) {
    for (const player of rows) {
      if (used.has(player.player_id)) continue;
      const candidate = { position, player };
      const existing = bestByPlayer.get(player.player_id);
      if (!existing || compareCandidates(candidate, existing) < 0) {
        bestByPlayer.set(player.player_id, candidate);
      }
    }
  }
  const picked = [...bestByPlayer.values()].sort(compareCandidates).slice(0, count);
  picked.forEach(item => used.add(item.player.player_id));
  return picked;
}

function toSlot(role: string, item: { position: Position; player: RankedPlayer }): XiSlot {
  return {
    role,
    position: item.position,
    player: item.player,
    rating: normalizeRating(item.player.calculated_score),
  };
}

export function buildEuropeanXI(byPosition: Partial<Record<Position, RankedPlayer[]>>): EuropeanXI {
  const used = new Set<number>();
  const rowsOf = (pos: Position) => ({ position: pos, rows: byPosition[pos] ?? [] });

  const gk = pickTop([rowsOf("GK")], 1, used)[0];
  const cbs = pickTop([rowsOf("CB")], 2, used);
  const fullbacks = pickTop([rowsOf("FB"), rowsOf("WB")], 2, used);
  const striker = pickTop([rowsOf("ST")], 1, used)[0];
  const cam = pickTop([rowsOf("CAM")], 1, used)[0];
  const mids = pickTop([rowsOf("DM"), rowsOf("CM")], 2, used);
  const wingers = pickTop([rowsOf("Winger")], 2, used);

  const attack: XiSlot[] = [
    ...(wingers[0] ? [toSlot("LW", wingers[0])] : []),
    ...(striker ? [toSlot("ST", striker)] : []),
    ...(wingers[1] ? [toSlot("RW", wingers[1])] : []),
  ];
  const midfield: XiSlot[] = [
    ...(mids[0] ? [toSlot("LCM", mids[0])] : []),
    ...(cam ? [toSlot("CAM", cam)] : []),
    ...(mids[1] ? [toSlot("RCM", mids[1])] : []),
  ];
  const defense: XiSlot[] = [
    ...(fullbacks[0] ? [toSlot("LB", fullbacks[0])] : []),
    ...(cbs[0] ? [toSlot("LCB", cbs[0])] : []),
    ...(cbs[1] ? [toSlot("RCB", cbs[1])] : []),
    ...(fullbacks[1] ? [toSlot("RB", fullbacks[1])] : []),
  ];
  const goalkeeper = gk ? toSlot("GK", gk) : null;

  const all = [...attack, ...midfield, ...defense, ...(goalkeeper ? [goalkeeper] : [])];
  const ratings = all.map(s => s.rating).filter((r): r is number => r !== null);
  const averageRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

  return { attack, midfield, defense, goalkeeper, averageRating };
}
