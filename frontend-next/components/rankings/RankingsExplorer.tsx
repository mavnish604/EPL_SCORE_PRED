"use client";

import { useEffect, useRef, useState } from "react";
import PlayerPortrait from "./PlayerPortrait";
import PlayerComparison, { comparisonLimit, type ComparedPlayer } from "./PlayerComparison";
import Link from "next/link";
import { verifierParam } from "@/lib/auth";
import { useSearchParams } from "next/navigation";
import { LogIn, Search, UserPlus } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultSeason, leaderboardPath, pageSize, playerPath, positions, searchPath,
  type PlayerStats, type Position, type Rankings, type SearchResults } from "@/lib/api/rankings";
import { benchmarkPlayers, type BenchmarkPlayer } from "@/lib/benchmarkPlayers";
import { statValue } from "@/lib/playerMetrics";
import BenchmarkProfile from "./BenchmarkProfile";
import EuropeanXI from "./EuropeanXI";
import PositionMap from "./PositionMap";
import PlayerProfile from "./PlayerProfile";
import RankingsResource from "./RankingsResource";

const field = "h-10 rounded-lg border border-input bg-background px-3 text-sm";
const roleCoordinates: Record<Position, [number, number]> = {
  ST: [90, 52], Winger: [79, 19], CAM: [69, 61], CM: [52, 32], DM: [39, 55],
  CB: [23, 58], FB: [21, 20], WB: [48, 83], GK: [8, 49],
};

function PositionPitch({ position, select }: { position: Position; select: (p: Position) => void }) {
  return (
    <div role="group" aria-label="Choose a position" className="relative mx-auto aspect-[2/1] w-full max-w-md rounded-2xl border border-primary/30 bg-accent">
      <div aria-hidden="true" className="pointer-events-none absolute inset-[6%] border border-primary/25">
        <div className="absolute left-1/2 h-full border-l border-primary/25" />
        <div className="absolute left-1/2 top-1/2 aspect-square h-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/25" />
        <div className="absolute inset-y-1/4 left-0 w-[13%] border border-l-0 border-primary/25" />
        <div className="absolute inset-y-1/4 right-0 w-[13%] border border-r-0 border-primary/25" />
      </div>
      {Object.entries(roleCoordinates).map(([code, [x, y]]) => {
        const role = code as Position;
        return <button key={role} type="button" aria-label={positions[role]} title={positions[role]}
          aria-pressed={position === role} onClick={() => select(role)} style={{ left: `${x}%`, top: `${y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-card px-2 py-1.5 text-xs font-bold shadow-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:px-3">
          {code}
        </button>;
      })}
    </div>
  );
}

export default function RankingsExplorer() {
  const { user } = useAuth();
  return <Explorer key={user?.id ?? "guest"} />;
}

const LINEUP_STORAGE_KEY = "lapausa-compare-lineup";

function Explorer() {
  const [selected, setSelected] = useState<ComparedPlayer[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = window.sessionStorage.getItem(LINEUP_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ComparedPlayer[]) : [];
    } catch {
      return [];
    }
  });
  const [activeBenchmark, setActiveBenchmark] = useState<BenchmarkPlayer | null>(null);
  const [retryingSession, setRetryingSession] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const params = useSearchParams();

  useEffect(() => {
    try {
      window.sessionStorage.setItem(LINEUP_STORAGE_KEY, JSON.stringify(selected));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }, [selected]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const { user, loading, sessionUnavailable, refreshSession, isAuthConfigured, openAuthModal } = useAuth();
  const rawPosition = params.get("position") ?? "ST";
  const position = Object.hasOwn(positions, rawPosition) ? rawPosition as Position : "ST";
  const season = defaultSeason;
  const topFive = params.get("scope") === "top5";
  const rawOffset = Number(params.get("offset"));
  const offset = Number.isSafeInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0;
  const query = params.get("q")?.trim() || "";
  const rawId = Number(params.get("player"));
  const playerId = Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null;

  const rawView = params.get("view");
  const view = playerId || query || rawView === "stats" ? "stats" : rawView === "compare" ? "compare" : rawView === "xi" ? "xi" : "rankings";

  function href(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    next.delete(verifierParam);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    return next.size ? `/rankings?${next}` : "/rankings";
  }
  function change(filters: Record<string, string | null>) {
    window.history.replaceState(null, "", href(filters));
  }
  const playerHref = (id: number, team?: string) => href({ player: String(id), team: team ?? null });

  return <>
    <header className="grid items-center gap-6 py-8 sm:py-12 md:grid-cols-[1fr_minmax(290px,38%)]">
      <div>
        <h1 className="text-4xl font-semibold tracking-[-0.045em] sm:text-6xl">{view === "stats" ? "Player stats" : view === "compare" ? "Compare players" : view === "xi" ? "European XI" : "Player rankings"}</h1>
      </div>
      {view === "rankings" && !activeBenchmark && <PositionPitch position={position} select={p => { setActiveBenchmark(null); change({ position: p, q: null, offset: null }); }} />}
    </header>
    <nav aria-label="Player tools" className="mb-5 flex w-fit flex-wrap gap-1 rounded-2xl border bg-card p-1">
      {([["rankings","Rankings"],["xi","European XI"],["stats","Player stats"],["compare","Compare"]] as const).map(([key,title]) =>
        <Link key={key} href={href({view:key, player:null, team:null, q:null})} aria-current={view === key ? "page" : undefined} onClick={() => setActiveBenchmark(null)}
          className="rounded-xl px-4 py-2 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
          {title}{key === "compare" && selected.length > 0 && ` (${selected.length})`}
        </Link>)}
    </nav>
    {loading ? <p role="status">Checking your session…</p> : !user ? (
      <Card className="mx-auto max-w-lg rounded-2xl border-border bg-card shadow-md">
        <CardHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <LogIn aria-hidden="true" className="size-5" />
          </div>
          <CardTitle className="text-2xl tracking-tight">
            {isAuthConfigured ? "Sign in to continue" : "Sign-in is unavailable"}
          </CardTitle>
          <CardDescription>
            {isAuthConfigured
              ? "Sign in to explore nine-position player rankings, the European XI, detailed season stats, and head-to-head player comparisons."
              : "Authentication is not configured for this environment."}
          </CardDescription>
        </CardHeader>
        {sessionUnavailable && (
          <CardContent>
            <p role="alert" className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
              Could not check your existing session automatically. Sign in to continue, or retry if a network or privacy blocker interrupted the check.
            </p>
          </CardContent>
        )}
        <CardFooter className="flex flex-wrap gap-2.5">
          {isAuthConfigured && (
            <>
              <Button onClick={() => openAuthModal("signin")}>
                <LogIn aria-hidden="true" className="size-4" />
                Sign in
              </Button>
              <Button variant="outline" onClick={() => openAuthModal("signup")}>
                <UserPlus aria-hidden="true" className="size-4" />
                Create account
              </Button>
            </>
          )}
          {sessionUnavailable && (
            <Button
              variant="outline"
              disabled={retryingSession}
              onClick={async () => {
                setRetryingSession(true);
                try {
                  await refreshSession();
                } finally {
                  setRetryingSession(false);
                }
              }}
            >
              {retryingSession ? "Checking…" : "Retry"}
            </Button>
          )}
        </CardFooter>
      </Card>
    ) : (
      <div key={user.id} className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border py-4">
          {playerId ? <Link className="py-2 text-sm font-semibold text-primary underline" href={href({ player: null, team: null, view: query ? "stats" : "rankings" })}>
            {query ? "Back to search results" : "Back to rankings"}
          </Link> : view === "compare" ? <label className="flex items-center gap-2 text-sm">Position<select className={field} value={position} onChange={e => change({position:e.target.value,offset:null})}>{Object.entries(positions).map(([key,name]) => <option key={key} value={key}>{name}</option>)}</select></label> : <form className="flex max-w-full items-end gap-2" onSubmit={e => {
            e.preventDefault();
            change({ q: String(new FormData(e.currentTarget).get("q") || "").trim(), offset: null });
          }}>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Find a player
              <input ref={searchInputRef} key={query} name="q" defaultValue={query} placeholder="Player name (press /)" type="search" className={field} />
            </label>
            <Button type="submit" variant="secondary" className="h-10"><Search aria-hidden="true" />Search</Button>
          </form>}
          <span className="text-sm font-semibold text-muted-foreground">Season {season}</span>
        </div>
        {view === "compare" && (
          <PlayerComparison
            season={season}
            selected={selected}
            onAdd={player =>
              setSelected(rows =>
                [...rows.filter(r => r.player_id !== player.player_id), player].slice(0, comparisonLimit),
              )
            }
            remove={id => setSelected(rows => rows.filter(row => row.player_id !== id))}
          />
        )}
        {playerId ? <RankingsResource<PlayerStats> path={playerPath(playerId, season)} loadingLabel="Loading player stats">
          {data => <PlayerProfile key={playerId + season} data={data} initialPosition={position} initialTeam={params.get("team")} compareDisabled={selected.length >= comparisonLimit && !selected.some(p => p.player_id === data.player_id)}
            onCompare={record => {
              setSelected(rows => [...rows.filter(p => p.player_id !== data.player_id), { ...record, player_id:data.player_id, player_name:data.player_name, role:record.position }].slice(0,comparisonLimit));
              change({view:"compare", q:null, player:null, team:null});
            }} />}
        </RankingsResource> : query ? (
          <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
              <h2 className="text-xl font-semibold">Players matching “{query}”</h2>
              <Button variant="outline" onClick={() => change({ q: null })}>Clear search</Button>
            </div>
            <RankingsResource<SearchResults> path={searchPath(query)} loadingLabel="Searching players">
              {({ players }) => players.length ? <ul className="divide-y divide-border">{players.map(p => (
                <li key={p.player_id}><Link href={playerHref(p.player_id)} className="flex flex-wrap justify-between gap-2 px-5 py-3 hover:bg-accent">
                  <strong>{p.player_name}</strong><span className="text-sm text-muted-foreground">{p.teams.join(", ")}</span>
                </Link></li>
              ))}</ul> : <p className="p-5">No players match this name.</p>}
            </RankingsResource>
          </section>
        ) : view === "xi" ? (
          <EuropeanXI season={season} topFive={topFive} onToggleTopFive={checked => change({ scope: checked ? "top5" : null, offset: null })} playerHref={playerHref} />
        ) : view === "stats" ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{["Erling Haaland","Kylian Mbappé","Bukayo Saka","Lamine Yamal"].map(name =>
            <Link key={name} href={href({view:"stats",q:name})} className="group overflow-hidden rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary hover:bg-accent/40">
              <PlayerPortrait name={name} team="" /><strong className="mt-3 block">{name}</strong>
            </Link>)}</div>
        ) : activeBenchmark ? (
          <BenchmarkProfile
            player={activeBenchmark}
            onBack={() => setActiveBenchmark(null)}
            isSelected={selected.some(r => r.player_id === activeBenchmark.player_id)}
            compareDisabled={selected.length >= comparisonLimit}
            onCompare={() => {
              const record = activeBenchmark.record;
              setSelected(rows =>
                rows.some(r => r.player_id === activeBenchmark.player_id)
                  ? rows.filter(r => r.player_id !== activeBenchmark.player_id)
                  : [
                      ...rows,
                      {
                        ...record,
                        player_id: activeBenchmark.player_id,
                        player_name: activeBenchmark.name,
                        role: record.position,
                      },
                    ].slice(0, comparisonLimit),
              );
              setActiveBenchmark(null);
              change({ view: "compare", q: null, player: null, team: null });
            }}
          />
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <section className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
                <h2 className="text-xl font-semibold">{positions[position]} rankings</h2>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={topFive}
                  className="size-4 accent-primary" onChange={e => change({ scope: e.target.checked ? "top5" : null, offset: null })} />Top five leagues only</label>
              </div>
              <RankingsResource<Rankings> path={leaderboardPath(position, season, topFive, offset)} loadingLabel="Loading rankings">
                {({ players }) => <>
                  {players.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                    <caption className="sr-only">{positions[position]} rankings for {season}. Calculated scores are out of 1000.</caption>
                    <thead className="bg-muted/50 text-muted-foreground"><tr>
                      {["Rank", "Player", "Minutes", "Score / 1000", "Compare"].map(h => <th scope="col" key={h} className="px-3 py-3 font-medium sm:px-5">{h}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-border">{players.slice(0, pageSize).map((p, i) => <tr key={p.ranking_id} className="hover:bg-accent/60">
                      <td className="px-3 py-3 tabular-nums text-muted-foreground sm:px-5">{offset + i + 1}</td>
                      <td className="px-3 py-3 sm:px-5"><div className="flex items-center gap-3"><PlayerPortrait compact name={p.player_name} team={p.team} /><div><Link href={playerHref(p.player_id, p.team)} className="font-bold hover:text-primary hover:underline">{p.player_name}</Link>
                        <span className="block text-xs text-muted-foreground">{p.team}</span></div></div></td>
                      <td className="px-3 py-3 tabular-nums sm:px-5">{statValue(p.minutes_played)}</td>
                      <td className="px-3 py-3 sm:px-5"><div className="flex items-center gap-2">
                        <span className="w-9 tabular-nums">{statValue(p.calculated_score)}</span>
                        <span aria-hidden="true" className="h-2 w-12 overflow-hidden rounded bg-muted sm:w-24">
                          <span className="block h-full rounded bg-primary" style={{ width: `${(p.calculated_score ?? 0) / 10}%` }} />
                        </span>
                      </div></td>
                      <td className="px-3 py-3"><button type="button"
                        aria-label={`Compare ${p.player_name} for ${p.team}`}
                        aria-pressed={selected.some(row => row.player_id === p.player_id)}
                        disabled={selected.length >= comparisonLimit && !selected.some(row => row.player_id === p.player_id)}
                        className="rounded-full border px-3 py-1.5 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-40"
                        onClick={() => setSelected(rows => rows.some(row => row.player_id === p.player_id)
                          ? rows.filter(row => row.player_id !== p.player_id) : [...rows, { ...p, role: position }].slice(0, comparisonLimit))}>
                        {selected.some(row => row.player_id === p.player_id) ? "Selected" : "Compare"}
                      </button></td>
                    </tr>)}</tbody>
                  </table></div> : <p className="p-5">No ranked players for this selection.</p>}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 text-sm">
                    <span className="text-muted-foreground">{players.length ? `Ranks ${offset + 1}–${offset + Math.min(players.length, pageSize)}` : "0 results"}</span>
                    <div className="flex gap-2">
                      <Button variant="outline" disabled={!offset} onClick={() => change({ offset: String(Math.max(0, offset - pageSize)) })}>Previous</Button>
                      <Button variant="outline" disabled={players.length <= pageSize} onClick={() => change({ offset: String(offset + pageSize) })}>Next</Button>
                    </div>
                  </div>
                </>}
              </RankingsResource>
            </section>

            <aside aria-label="Benchmark players" className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-lg font-semibold tracking-tight">Benchmark 3</h2>
                <p className="text-xs text-muted-foreground">{positions[position]} reference seasons</p>
              </div>
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Three benchmark players for {positions[position]}</caption>
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Player</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Season stats</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {benchmarkPlayers[position].map(bp => (
                    <tr
                      key={bp.name + bp.season}
                      onClick={() => setActiveBenchmark(bp)}
                      className="cursor-pointer align-top transition-colors hover:bg-accent/60"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setActiveBenchmark(bp);
                          }}
                          className="flex items-center gap-3 text-left"
                        >
                          <PlayerPortrait compact eager historical name={bp.name} team={bp.team} />
                          <div className="min-w-0">
                            <p className="truncate font-bold hover:text-primary hover:underline">{bp.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{bp.team}</p>
                            <p className="text-[11px] font-medium text-primary">{bp.season}</p>
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <dl className="inline-grid grid-cols-3 gap-x-2.5 gap-y-0.5 text-right">
                          {bp.stats.map(st => (
                            <div key={st.label}>
                              <dt className="text-[10px] text-muted-foreground">{st.label}</dt>
                              <dd className="text-xs font-bold">{st.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </aside>
          </div>
        )}
        {(view === "rankings" || view === "compare") &&
          <PositionMap position={position} season={season} topFive={topFive} playerHref={playerHref} />}
        <details className="mt-8 rounded-2xl border border-border bg-muted/40 p-5 text-sm leading-relaxed text-muted-foreground">
          <summary className="cursor-pointer font-semibold text-foreground">Scoring method</summary>
          <p>Outfield scores give 50% weight to position-specific elite benchmarks, 40% to performance against season peers in the same position, and 10% to goals plus assists per 90 minutes compared with those peers. Goalkeepers use 55% benchmarks and 45% peer performance.</p>
          <p className="mt-2">Available components share the weight when data is missing. Below 450 minutes, the model reduces scores above 300 to account for smaller samples. It then adjusts for competition strength and Champions League participation and rounds the final score to a whole number from 0 to 1000.</p>
        </details>
      </div>
    )}
  </>;
}
