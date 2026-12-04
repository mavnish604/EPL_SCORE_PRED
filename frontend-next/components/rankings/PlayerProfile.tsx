"use client";

import { useState } from "react";
import { type PlayerStats, type StatRecord, positions } from "@/lib/api/rankings";
import { statValue, metricLabel } from "@/lib/playerMetrics";
import PeerCharts from "./PeerCharts";
import PlayerPortrait from "./PlayerPortrait";

const overview = {
  minutes_played: "Minutes", matches_played: "Matches", goals: "Goals", assists: "Assists",
  avg_rating: "Average rating", position_score: "Position score",
} as const;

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
              <dt>{metricLabel(key)}</dt><dd className="font-semibold tabular-nums">{statValue(value)}{percent && value !== null && "%"}</dd>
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
    !metadata.has(entry[0]) && typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] !== 0,
  );
  const percentage = (key: string) => key.endsWith("_pct") || key === "goal_conversion_rate";
  return <div className="grid items-start gap-4 md:grid-cols-2">
    <MetricChart title="Per 90 minutes" entries={entries.filter(([key]) => key.endsWith("_p90"))} />
    <MetricChart title="Success rates" percent entries={entries.filter(([key]) => percentage(key))} />
    <MetricChart title="Season totals" entries={entries.filter(([key]) => !percentage(key) && !key.endsWith("_p90"))} />
  </div>;
}

export default function PlayerProfile({ data, initialPosition, initialTeam, onCompare, compareDisabled }: {
  data: PlayerStats; initialPosition: string; initialTeam: string | null; onCompare: (record: PlayerStats["records"][number]) => void; compareDisabled: boolean;
}) {
  const initial = data.records.findIndex(r => r.position === initialPosition && (!initialTeam || r.team === initialTeam));
  const [index, setIndex] = useState(Math.max(0, initial));
  const record = data.records[index];
  if (!record) return <p className="p-6" role="status">No stats for {data.player_name} in {data.season}.</p>;

  return (
    <article className="space-y-5">
      <header className="profile-banner flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-card p-6">
        <PlayerPortrait key={data.player_id + record.team} name={data.player_name} team={record.team} />
        <div className="min-w-0 flex-1 basis-48">
          <p className="mb-1.5 text-sm text-muted-foreground">{record.team}, {data.season}</p>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{data.player_name}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{positions[record.position]} — {record.competitions.split(",").map(s => s.trim().replaceAll("_", " ")).join(", ")}</p>
        </div>
        <div className="min-w-32">
          <p className="text-sm text-muted-foreground">Calculated score</p>
          <p className="mt-1 text-3xl font-bold text-primary">{statValue(record.calculated_score)} <span className="text-sm text-muted-foreground">/ 1000</span></p>
        </div>
        <button disabled={compareDisabled} onClick={() => onCompare(record)} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{compareDisabled ? "Lineup full" : "Compare player"}</button>
      </header>
      {data.records.length > 1 && <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="mb-3 font-semibold">Compare position scores</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.records.map((r, i) => <button key={r.position + r.ranking_id} type="button" aria-pressed={i === index}
            onClick={() => setIndex(i)} className="rounded-lg border border-border p-3 text-left text-sm aria-pressed:border-primary aria-pressed:bg-accent">
            <span className="flex justify-between gap-4"><span>{r.position}, {r.team}</span><strong>{statValue(r.calculated_score)}</strong></span>
            <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded bg-muted">
              <span className="block h-full rounded bg-primary" style={{ width: `${(r.calculated_score ?? 0) / 10}%` }} />
            </span>
          </button>)}
        </div>
      </section>}
      <section>
        <h3 className="mb-3 text-xl font-semibold">Season stats <span className="text-sm font-normal text-muted-foreground">({record.position})</span></h3>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
          {Object.entries(overview).filter(([key]) => typeof record[key] === "number" && record[key] !== 0).map(([key, title]) => <div key={key} className="rounded-xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{title}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{statValue(record[key])}</dd>
          </div>)}
        </dl>
      </section>
      <PeerCharts record={record} season={data.season} />
      <RecordMetrics record={record} />
    </article>
  );
}
