"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LockKeyhole, Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { defaultSeason, leaderboardPath, pageSize, playerPath, positions, searchPath,
  type PlayerStats, type Position, type Rankings, type SearchResults } from "@/lib/api/rankings";
import PlayerProfile, { statValue } from "./PlayerProfile";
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
  const params = useSearchParams();
  const { user, loading, isAuthConfigured, openAuthModal } = useAuth();
  const rawPosition = params.get("position") ?? "ST";
  const position = Object.hasOwn(positions, rawPosition) ? rawPosition as Position : "ST";
  const rawSeason = params.get("season") ?? "";
  const season = /^\d{4}-\d{4}$/.test(rawSeason) ? rawSeason : defaultSeason;
  const topFive = params.get("scope") === "top5";
  const rawOffset = Number(params.get("offset"));
  const offset = Number.isSafeInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0;
  const query = params.get("q")?.trim() || "";
  const rawId = Number(params.get("player"));
  const playerId = Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null;

  function href(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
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
        <h1 className="text-4xl font-semibold tracking-[-0.055em] sm:text-6xl">{playerId ? "Player stats" : "Player rankings"}<span className="text-primary">.</span></h1>
        {!playerId && <p className="mt-3 max-w-md text-muted-foreground">Choose a position to compare scores, or search for a player’s season stats.</p>}
      </div>
      {!playerId && <PositionPitch position={position} select={p => change({ position: p, q: null, offset: null })} />}
    </header>
    {loading ? <p role="status">Checking your session…</p> : !user ? (
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <LockKeyhole aria-hidden="true" className="mb-4 size-6 text-primary" />
        <h2 className="text-xl font-semibold">{isAuthConfigured ? "Sign in to view player stats" : "Sign-in is unavailable"}</h2>
        {isAuthConfigured && <Button className="mt-4" onClick={() => openAuthModal("signin")}>Sign in</Button>}
      </section>
    ) : (
      <div key={user.id} className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border py-4">
          {playerId ? <Link className="py-2 text-sm font-semibold text-primary underline" href={href({ player: null, team: null })}>
            {query ? "Back to search results" : "Back to rankings"}
          </Link> : <form className="flex max-w-full items-end gap-2" onSubmit={e => {
            e.preventDefault();
            change({ q: String(new FormData(e.currentTarget).get("q") || "").trim(), offset: null });
          }}>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Find a player
              <input key={query} name="q" defaultValue={query} placeholder="Player name" type="search" className={field} />
            </label>
            <Button type="submit" variant="secondary" className="h-10"><Search aria-hidden="true" />Search</Button>
          </form>}
          {(!query || playerId) && <form className="flex items-end gap-2" onSubmit={e => {
            e.preventDefault();
            change({ season: String(new FormData(e.currentTarget).get("season")), offset: null });
          }}>
            <label className="grid gap-1 text-sm font-medium">Season
              <input key={season} name="season" required pattern="[0-9]{4}-[0-9]{4}" title="Use YYYY-YYYY" maxLength={9} defaultValue={season} className={field + " w-28"} />
            </label>
            <Button type="submit" variant="outline" className="h-10">Apply</Button>
          </form>}
        </div>
        {playerId ? <RankingsResource<PlayerStats> path={playerPath(playerId, season)} loadingLabel="Loading player stats">
          {data => <PlayerProfile key={playerId + season} data={data} initialPosition={position} initialTeam={params.get("team")} />}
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
        ) : (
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
                    {["Rank", "Player", "Minutes", "Score / 1000"].map(h => <th scope="col" key={h} className="px-3 py-3 font-medium sm:px-5">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-border">{players.slice(0, pageSize).map((p, i) => <tr key={p.ranking_id} className="hover:bg-accent/60">
                    <td className="px-3 py-3 tabular-nums text-muted-foreground sm:px-5">{offset + i + 1}</td>
                    <td className="px-3 py-3 sm:px-5"><Link href={playerHref(p.player_id, p.team)} className="font-bold hover:text-primary hover:underline">{p.player_name}</Link>
                      <span className="block text-xs text-muted-foreground">{p.team}</span></td>
                    <td className="px-3 py-3 tabular-nums sm:px-5">{statValue(p.minutes_played)}</td>
                    <td className="px-3 py-3 sm:px-5"><div className="flex items-center gap-2">
                      <span className="w-9 tabular-nums">{statValue(p.calculated_score)}</span>
                      <span aria-hidden="true" className="h-2 w-12 overflow-hidden rounded bg-muted sm:w-24">
                        <span className="block h-full rounded bg-primary" style={{ width: `${(p.calculated_score ?? 0) / 10}%` }} />
                      </span>
                    </div></td>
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
        )}
      </div>
    )}
  </>;
}
