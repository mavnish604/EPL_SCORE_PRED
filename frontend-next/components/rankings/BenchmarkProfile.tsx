"use client";

import { positions } from "@/lib/api/rankings";
import type { BenchmarkPlayer } from "@/lib/benchmarkPlayers";
import { metricLabel, statValue } from "@/lib/playerMetrics";
import PlayerPortrait from "./PlayerPortrait";

const overviewKeys = ["matches_played", "minutes_played", "goals", "assists"] as const;
const overviewTitles: Record<(typeof overviewKeys)[number], string> = {
  matches_played: "Matches",
  minutes_played: "Minutes",
  goals: "Goals",
  assists: "Assists",
};
const skipKeys = new Set(["ranking_id", "team", "competitions", "position", "calculated_score", ...overviewKeys]);

export default function BenchmarkProfile({
  player,
  onBack,
  onCompare,
  isSelected,
  compareDisabled,
}: {
  player: BenchmarkPlayer;
  onBack: () => void;
  onCompare: () => void;
  isSelected: boolean;
  compareDisabled: boolean;
}) {
  const entries = Object.entries(player.record).filter(
    (entry): entry is [string, number] =>
      !skipKeys.has(entry[0]) && typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] !== 0,
  );
  const percentage = (key: string) => key.endsWith("_pct") || key === "goal_conversion_rate";
  const per90 = entries.filter(([key]) => key.endsWith("_p90"));
  const rates = entries.filter(([key]) => percentage(key));

  return (
    <article className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-semibold text-primary underline underline-offset-4"
      >
        Back to rankings
      </button>

      <header className="flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-card p-6">
        <PlayerPortrait historical name={player.name} team={player.team} />
        <div className="min-w-0 flex-1 basis-48">
          <p className="mb-1.5 text-sm text-muted-foreground">
            {player.team}, {player.season}
          </p>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{player.name}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {positions[player.record.position]} — {player.league}
          </p>
        </div>
        <button
          type="button"
          disabled={compareDisabled && !isSelected}
          onClick={onCompare}
          className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
            isSelected
              ? "border border-primary bg-accent text-accent-foreground"
              : "bg-primary text-primary-foreground"
          }`}
        >
          {isSelected ? "In comparison" : compareDisabled ? "Lineup full" : "Compare player"}
        </button>
      </header>

      <section className="rounded-2xl border border-border bg-card p-6">
        <h3 className="text-lg font-semibold">Why {player.season} was elite</h3>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {player.summary}
        </p>
      </section>

      <section>
        <h3 className="mb-3 text-xl font-semibold">
          Season stats <span className="text-sm font-normal text-muted-foreground">({player.season})</span>
        </h3>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {overviewKeys
            .filter(key => typeof player.record[key] === "number" && player.record[key] !== 0)
            .map(key => (
              <div key={key} className="rounded-xl border border-border bg-card p-4">
                <dt className="text-sm text-muted-foreground">{overviewTitles[key]}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{statValue(player.record[key])}</dd>
              </div>
            ))}
        </dl>
      </section>

      <div className="grid items-start gap-4 md:grid-cols-2">
        {per90.length > 0 && (
          <figure className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <figcaption className="mb-4 font-semibold">Per 90 minutes</figcaption>
            <dl className="space-y-3">
              {per90.map(([key, value]) => (
                <div key={key} className="flex justify-between gap-4 border-b border-border/60 pb-2 text-sm last:border-0 last:pb-0">
                  <dt className="text-muted-foreground">{metricLabel(key)}</dt>
                  <dd className="font-semibold tabular-nums">{statValue(value)}</dd>
                </div>
              ))}
            </dl>
          </figure>
        )}
        {rates.length > 0 && (
          <figure className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <figcaption className="mb-4 font-semibold">Success rates</figcaption>
            <dl className="space-y-3">
              {rates.map(([key, value]) => (
                <div key={key} className="flex justify-between gap-4 border-b border-border/60 pb-2 text-sm last:border-0 last:pb-0">
                  <dt className="text-muted-foreground">{metricLabel(key)}</dt>
                  <dd className="font-semibold tabular-nums">{statValue(value)}%</dd>
                </div>
              ))}
            </dl>
          </figure>
        )}
      </div>
    </article>
  );
}
