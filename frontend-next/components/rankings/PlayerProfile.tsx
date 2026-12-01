"use client";

import { useState } from "react";
import { type PlayerStats, type StatRecord, positions } from "@/lib/api/rankings";
import PlayerPortrait from "./PlayerPortrait";

export function statValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("en-GB", { maximumFractionDigits: 3 }) : "—";
}

const overview = {
  minutes_played: "Minutes", matches_played: "Matches", goals: "Goals", assists: "Assists",
  avg_rating: "Average rating", position_score: "Position score",
} as const;

const metricLabels: Record<string, string> = {
  xa: "Expected assists", npxg: "Non-penalty expected goals", sot: "Shots on target",
  xg_chain: "xG chain", xg_buildup: "xG buildup", succ_dribbles: "Successful dribbles",
  psxg_minus_ga: "Post-shot xG minus goals conceded", goal_conversion_rate: "Goal conversion",
};

function label(field: string) {
  const key = field.replace(/_(p90|pct)$/, "");
  if (metricLabels[key]) return metricLabels[key];
  const words = key.replaceAll("_plus_", " + ").replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const metadata = new Set(["ranking_id", "player_id", "season", "team", "competitions", "position", "calculated_score", ...Object.keys(overview)]);

function MetricChart({ title, entries, percent }: {
  title: string; entries: [string, number | null][]; percent?: boolean;
}) {
  if (!entries.length) return null;
  const values = entries.map(([, value]) => value ?? 0);
  const low = Math.min(0, ...values);
  const high = percent ? 100 : Math.max(0, ...values);
  const range = high - low || 1;
  return (
    <figure className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <figcaption className="mb-5 font-semibold">{title}</figcaption>
      <dl className="space-y-4">
        {entries.map(([key, value]) => (
          <div key={key}>
            <div className="mb-1.5 flex justify-between gap-4 text-sm">
              <dt>{label(key)}</dt><dd className="font-semibold tabular-nums">{statValue(value)}{percent && value !== null && "%"}</dd>
            </div>
            <div aria-hidden="true" className="relative h-2 overflow-hidden rounded bg-muted">
              {value !== null && <span className="absolute h-full rounded bg-chart-1" style={{
                left: `${(Math.min(value, 0) - low) / range * 100}%`, width: `${Math.abs(value) / range * 100}%`,
              }} />}
              {low < 0 && <span className="absolute h-full border-l border-foreground" style={{ left: `${-low / range * 100}%` }} />}
            </div>
          </div>
        ))}
      </dl>
      <div aria-hidden="true" className="mt-4 flex justify-between border-t border-border pt-1 text-xs text-muted-foreground">
        <span>{statValue(low)}</span><span>{statValue(high)}{percent && "%"}</span>
      </div>
    </figure>
  );
}

function RecordMetrics({ record }: { record: StatRecord }) {
  const entries = Object.entries(record).filter((entry): entry is [string, number | null] =>
    !metadata.has(entry[0]) && (entry[1] === null || typeof entry[1] === "number"),
  );
  const percentage = (key: string) => key.endsWith("_pct") || key === "goal_conversion_rate";
  return <div className="grid items-start gap-4 md:grid-cols-2">
    <MetricChart title="Per 90 minutes" entries={entries.filter(([key]) => key.endsWith("_p90"))} />
    <MetricChart title="Success rates" percent entries={entries.filter(([key]) => percentage(key))} />
    <MetricChart title="Season totals" entries={entries.filter(([key]) => !percentage(key) && !key.endsWith("_p90"))} />
  </div>;
}

export default function PlayerProfile({ data, initialPosition, initialTeam }: {
  data: PlayerStats; initialPosition: string; initialTeam: string | null;
}) {
  const initial = data.records.findIndex(r => r.position === initialPosition && (!initialTeam || r.team === initialTeam));
  const [index, setIndex] = useState(Math.max(0, initial));
  const record = data.records[index];
  if (!record) return <p className="p-6" role="status">No stats for {data.player_name} in {data.season}.</p>;

  return (
    <article className="space-y-5">
      <header className="flex flex-wrap items-center gap-6 rounded-3xl border border-border bg-card p-6">
        <PlayerPortrait key={data.player_id + record.team} name={data.player_name} team={record.team} />
        <div className="min-w-0 flex-1 basis-48">
          <p className="mb-2 text-sm text-muted-foreground">{record.team} · {data.season}</p>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{data.player_name}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{positions[record.position]} · {record.competitions.split(",").map(s => s.trim().replaceAll("_", " ")).join(" · ")}</p>
        </div>
        <div className="min-w-32">
          <p className="text-sm text-muted-foreground">Calculated score</p>
          <p className="mt-1 text-3xl font-bold text-primary">{statValue(record.calculated_score)} <span className="text-sm text-muted-foreground">/ 1000</span></p>
        </div>
      </header>
      {data.records.length > 1 && <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="mb-3 font-semibold">Compare position scores</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.records.map((r, i) => <button key={r.position + r.ranking_id} type="button" aria-pressed={i === index}
            onClick={() => setIndex(i)} className="rounded-lg border border-border p-3 text-left text-sm aria-pressed:border-primary aria-pressed:bg-accent">
            <span className="flex justify-between gap-4"><span>{r.position} · {r.team}</span><strong>{statValue(r.calculated_score)}</strong></span>
            <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded bg-muted">
              <span className="block h-full rounded bg-primary" style={{ width: `${(r.calculated_score ?? 0) / 10}%` }} />
            </span>
          </button>)}
        </div>
      </section>}
      <section>
        <h3 className="mb-3 text-xl font-semibold">Season stats <span className="text-sm text-muted-foreground">· {record.position}</span></h3>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(overview).map(([key, title]) => <div key={key} className="bg-card p-4">
            <dt className="text-sm text-muted-foreground">{title}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{statValue(record[key])}</dd>
          </div>)}
        </dl>
      </section>
      <RecordMetrics record={record} />
    </article>
  );
}
