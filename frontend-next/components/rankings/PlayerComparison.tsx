"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, PolarRadiusAxis } from "recharts";
import type { Player, StatRecord, Position } from "@/lib/api/rankings";
import { metricLabel, statValue } from "@/lib/playerMetrics";
import PlayerPortrait from "./PlayerPortrait";
import type { RadarAxis } from "./RadarScene";

const RadarScene = dynamic(() => import("./RadarScene"), { ssr: false });
export type ComparedPlayer = Player & StatRecord & { role: Position };
const palette = ["#78aa54", "#579ed4", "#cf835d", "#a584cf", "#d0ac48"];
export const comparisonLimit = palette.length;
const summary = new Set(["avg_rating", "position_score", "goals", "assists", "minutes_played", "matches_played", "calculated_score"]);

function sharedAxes(players: ComparedPlayer[]): RadarAxis[] {
  if (players.length < 2) return [];
  return Object.keys(players[0]).filter(key => key !== "ranking_id" && key !== "player_id")
    .sort((a, b) => Number(summary.has(a)) - Number(summary.has(b)))
    .flatMap(key => {
      const values = players.map(p => p[key]);
      if (!values.every((v): v is number => typeof v === "number" && Number.isFinite(v) && v !== 0)) return [];
      const min = Math.min(0, ...values), max = Math.max(0, ...values);
      const unit = key.endsWith("_p90") ? " / 90" : key.endsWith("_pct") || key === "goal_conversion_rate" ? " (%)" : "";
      return [{ label: metricLabel(key) + unit, values, scaled: values.map(v => (v - min) / (max - min)) }];
    }).slice(0, 8);
}

export default function PlayerComparison({ selected, remove }: { selected: ComparedPlayer[]; remove: (id: number) => void }) {
  const [mode, setMode] = useState<"3D" | "2D">("3D");
  const fallback = useCallback(() => setMode("2D"), []);
  const axes = useMemo(() => sharedAxes(selected), [selected]);
  const colors = useMemo(() => palette.slice(0, selected.length), [selected.length]);
  return <section aria-label="Player comparison" className="rounded-3xl border bg-card p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">Lineup <span className="ml-2 text-muted-foreground">{selected.length} / {comparisonLimit}</span></h2>
      {axes.length >= 3 && <div className="flex rounded-xl bg-muted p-1">{(["2D", "3D"] as const).map(m =>
        <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className="rounded-lg px-4 py-1 text-sm aria-pressed:bg-card">{m}</button>)}</div>}
    </div>
    {selected.length < 2 && <p className="my-3 text-sm text-muted-foreground">Select two to five players below.</p>}
    <div className="mt-4 flex flex-wrap gap-2">{selected.map((p, i) => <button key={p.player_id} onClick={() => remove(p.player_id)}
      aria-label={`Remove ${p.player_name}`} className="flex items-center gap-2 rounded-xl border px-2 py-1 text-left" style={{ borderBottom: `3px solid ${colors[i]}` }}>
      <PlayerPortrait compact name={p.player_name} team={p.team} /><span className="text-sm font-semibold">{p.player_name}<small className="block font-normal text-muted-foreground">{p.role} · {p.team}</small></span><span aria-hidden="true">×</span>
    </button>)}</div>
    {axes.length >= 3 && <figure className="mt-4 overflow-hidden rounded-2xl bg-muted/50 p-2">
      {mode === "3D" ? <RadarScene axes={axes} colors={colors} onUnavailable={fallback} /> :
        <ResponsiveContainer width="100%" height={300}><RadarChart data={axes.map((a,i) => ({ ...a, axis: i+1 }))}>
          <PolarGrid /><PolarAngleAxis dataKey="axis" /><PolarRadiusAxis domain={[0,1]} tick={false} axisLine={false} />
          {selected.map((p,i) => <Radar key={p.player_id} name={p.player_name} dataKey={row => row.scaled[i]} stroke={colors[i]} fill={colors[i]} fillOpacity={0.12} isAnimationActive={false} />)}
        </RadarChart></ResponsiveContainer>}
      <figcaption className="px-3 pb-2 text-xs text-muted-foreground">{mode === "3D" && "Drag to rotate. Each layer is one player. "}Spokes scale independently across the selection.</figcaption>
    </figure>}
    {selected.length >= 2 && axes.length < 3 && <p className="mt-4 text-sm">Too few shared non-zero stats for a radar.</p>}
    {axes.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Metric</th>{selected.map(p => <th key={p.player_id} className="p-2 text-right">{p.player_name}</th>)}</tr></thead>
      <tbody>{axes.map((axis,i) => <tr key={axis.label} className="border-t"><th className="py-2 text-left font-normal">{i+1}. {axis.label}</th>{axis.values.map((v,j) => <td key={j} className="px-2 text-right tabular-nums">{statValue(v)}</td>)}</tr>)}</tbody>
    </table></div>}
  </section>;
}
