"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Search, X } from "lucide-react";
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, PolarRadiusAxis } from "recharts";
import { useAuth } from "@/components/AuthProvider";
import {
  playerPath,
  requestRankings,
  searchPath,
  type Player,
  type PlayerStats,
  type Position,
  type SearchResults,
  type StatRecord,
} from "@/lib/api/rankings";
import { metricLabel, statValue } from "@/lib/playerMetrics";
import PlayerPortrait from "./PlayerPortrait";
import type { RadarAxis } from "./RadarScene";

const RadarScene = dynamic(() => import("./RadarScene"), { ssr: false });
export type ComparedPlayer = Player & StatRecord & { role: Position };
const palette = ["#00d26a", "#5ca4f2", "#f09464", "#b296f5", "#edc85c"];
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

function CompareSearch({
  season,
  selectedIds,
  disabled,
  onAdd,
}: {
  season: string;
  selectedIds: Set<number>;
  disabled: boolean;
  onAdd: (player: ComparedPlayer) => void;
}) {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults["players"]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pickingId, setPickingId] = useState<number | null>(null);
  const [choices, setChoices] = useState<PlayerStats | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!user?.id || !trimmed || disabled) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      requestRankings<SearchResults>(searchPath(trimmed), user.id, controller.signal).then(
        data => {
          if (!controller.signal.aborted) {
            setResults(data.players.slice(0, 8));
            setSearching(false);
          }
        },
        err => {
          if (!controller.signal.aborted) {
            setSearchError(err instanceof Error ? err.message : "Could not search players.");
            setSearching(false);
          }
        },
      );
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, user?.id, disabled]);

  async function pickPlayer(playerId: number) {
    if (!user?.id || disabled) return;
    setPickingId(playerId);
    setSearchError(null);
    try {
      const controller = new AbortController();
      const stats = await requestRankings<PlayerStats>(playerPath(playerId, season), user.id, controller.signal);
      if (stats.records.length === 0) {
        setSearchError(`No ${season} stats found for ${stats.player_name}.`);
      } else if (stats.records.length === 1) {
        const record = stats.records[0];
        onAdd({
          ...record,
          player_id: stats.player_id,
          player_name: stats.player_name,
          role: record.position,
        });
        setQuery("");
        setResults([]);
        setChoices(null);
      } else {
        setChoices(stats);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Could not load player stats.");
    } finally {
      setPickingId(null);
    }
  }

  return (
    <div className="mt-4">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          disabled={disabled}
          onChange={e => {
            setQuery(e.target.value);
            setChoices(null);
          }}
          placeholder={disabled ? `Lineup full (${comparisonLimit} players max)` : "Search player to add (e.g. Haaland, Saka, Rodri)"}
          aria-label="Search player to add to comparison"
          className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-9 text-sm disabled:opacity-50"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear player search"
            onClick={() => {
              setQuery("");
              setResults([]);
              setChoices(null);
              setSearchError(null);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {searchError && <p role="alert" className="mt-2 text-xs text-destructive">{searchError}</p>}

      {choices && (
        <div className="mt-2 rounded-xl border border-border bg-muted/40 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold">Choose position record for {choices.player_name}</span>
            <button type="button" onClick={() => setChoices(null)} className="text-muted-foreground hover:text-foreground">Cancel</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {choices.records.map(record => (
              <button
                key={record.ranking_id}
                type="button"
                onClick={() => {
                  onAdd({
                    ...record,
                    player_id: choices.player_id,
                    player_name: choices.player_name,
                    role: record.position,
                  });
                  setQuery("");
                  setResults([]);
                  setChoices(null);
                }}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:border-primary"
              >
                {record.position}, {record.team} ({statValue(record.calculated_score)})
              </button>
            ))}
          </div>
        </div>
      )}

      {query.trim() && !choices && (
        <div className="mt-2 overflow-hidden rounded-xl border border-border bg-background">
          {searching ? (
            <p className="px-3.5 py-2.5 text-xs text-muted-foreground" role="status">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3.5 py-2.5 text-xs text-muted-foreground">No matching players found.</p>
          ) : (
            <ul className="divide-y divide-border">
              {results.map(player => {
                const alreadyAdded = selectedIds.has(player.player_id);
                const loadingThis = pickingId === player.player_id;
                return (
                  <li key={player.player_id}>
                    <button
                      type="button"
                      disabled={alreadyAdded || loadingThis}
                      onClick={() => pickPlayer(player.player_id)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-accent disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <strong className="block truncate font-semibold">{player.player_name}</strong>
                        <span className="block truncate text-xs text-muted-foreground">{player.teams.join(", ")}</span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-primary">
                        {alreadyAdded ? "Added" : loadingThis ? "Adding…" : "Add"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function PlayerComparison({
  season,
  selected,
  onAdd,
  remove,
}: {
  season: string;
  selected: ComparedPlayer[];
  onAdd: (player: ComparedPlayer) => void;
  remove: (id: number) => void;
}) {
  const [mode, setMode] = useState<"3D" | "2D">("3D");
  const fallback = useCallback(() => setMode("2D"), []);
  const axes = useMemo(() => sharedAxes(selected), [selected]);
  const colors = useMemo(() => palette.slice(0, selected.length), [selected.length]);
  const selectedIds = useMemo(() => new Set(selected.map(p => p.player_id)), [selected]);

  return (
    <section aria-label="Player comparison" className="rounded-2xl border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          Lineup <span className="ml-2 text-muted-foreground">{selected.length} / {comparisonLimit}</span>
        </h2>
        {axes.length >= 3 && (
          <div className="flex rounded-xl bg-muted p-1">
            {(["2D", "3D"] as const).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className="rounded-lg px-4 py-1 text-sm aria-pressed:bg-card"
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      <CompareSearch
        season={season}
        selectedIds={selectedIds}
        disabled={selected.length >= comparisonLimit}
        onAdd={onAdd}
      />

      {selected.length < 2 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Add two to five players above or from the rankings table.
        </p>
      )}

      {selected.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {selected.map((p, i) => (
            <button
              key={p.player_id}
              onClick={() => remove(p.player_id)}
              aria-label={`Remove ${p.player_name}`}
              className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left"
              style={{ borderBottom: `3px solid ${colors[i]}` }}
            >
              <PlayerPortrait compact name={p.player_name} team={p.team} />
              <span className="text-sm font-semibold">
                {p.player_name}
                <small className="block font-normal text-muted-foreground">{p.role}, {p.team}</small>
              </span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      {axes.length >= 3 && (
        <figure className="mt-4 overflow-hidden rounded-2xl bg-muted/50 p-2">
          {mode === "3D" ? (
            <RadarScene axes={axes} colors={colors} onUnavailable={fallback} />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <RadarChart data={axes.map((a, i) => ({ ...a, axis: i + 1 }))}>
                <PolarGrid />
                <PolarAngleAxis dataKey="axis" />
                <PolarRadiusAxis domain={[0, 1]} tick={false} axisLine={false} />
                {selected.map((p, i) => (
                  <Radar
                    key={p.player_id}
                    name={p.player_name}
                    dataKey={row => row.scaled[i]}
                    stroke={colors[i]}
                    fill={colors[i]}
                    fillOpacity={0.12}
                    isAnimationActive={false}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          )}
          <figcaption className="px-3 pb-2 text-xs text-muted-foreground">
            {mode === "3D" && "Drag to rotate. Each layer is one player. "}Spokes scale independently across the selection.
          </figcaption>
        </figure>
      )}

      {selected.length >= 2 && axes.length < 3 && (
        <p className="mt-4 text-sm">Too few shared non-zero stats for a radar.</p>
      )}

      {axes.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left">Metric</th>
                {selected.map(p => (
                  <th key={p.player_id} className="p-2 text-right">{p.player_name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {axes.map((axis, i) => (
                <tr key={axis.label} className="border-t">
                  <th className="py-2 text-left font-normal">{i + 1}. {axis.label}</th>
                  {axis.values.map((v, j) => (
                    <td key={j} className="px-2 text-right tabular-nums">{statValue(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
