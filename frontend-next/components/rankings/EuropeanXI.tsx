"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { RankingsError, requestEuropeanXI, type Position, type Rankings } from "@/lib/api/rankings";
import { buildEuropeanXI, formatRating, type XiSlot } from "@/lib/europeanXI";
import PlayerPortrait from "./PlayerPortrait";

type XiResult =
  | { data: Partial<Record<Position, Rankings["players"]>> }
  | { error: Error };

function ratingTone(rating: number | null) {
  if (rating === null) return "bg-white/15 text-white/80";
  if (rating >= 85) return "bg-[#91edb1] text-[#082318]";
  if (rating >= 75) return "bg-[#77baff] text-[#081b2d]";
  return "bg-white/20 text-white";
}

function PitchPlayer({
  slot,
  playerHref,
  className = "",
}: {
  slot: XiSlot;
  playerHref: (id: number, team: string) => string;
  className?: string;
}) {
  return (
    <Link
      href={playerHref(slot.player.player_id, slot.player.team)}
      className={`group flex flex-col items-center text-center focus:outline-none ${className}`}
    >
      <div className="relative rounded-full p-0.5 ring-2 ring-white/25 transition group-hover:ring-[#91edb1] group-focus-visible:ring-[#91edb1]">
        <PlayerPortrait compact eager name={slot.player.player_name} team={slot.player.team} />
        <span className="absolute -bottom-1 -right-1 rounded-md bg-[#0b1017]/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#91edb1] ring-1 ring-white/15">
          {slot.position}
        </span>
      </div>
      <span className="mt-2 max-w-[6.25rem] truncate text-xs font-bold text-white group-hover:text-[#91edb1] sm:max-w-[8.5rem] sm:text-sm">
        {slot.player.player_name}
      </span>
      <span className="max-w-[6.25rem] truncate text-[10px] text-white/70 sm:max-w-[8.5rem] sm:text-[11px]">
        {slot.player.team}
      </span>
      <span
        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-xs font-extrabold tabular-nums shadow-sm ${ratingTone(slot.rating)}`}
      >
        {formatRating(slot.rating)}
      </span>
    </Link>
  );
}

export default function EuropeanXI({
  season,
  topFive,
  onToggleTopFive,
  playerHref,
}: {
  season: string;
  topFive: boolean;
  onToggleTopFive: (checked: boolean) => void;
  playerHref: (id: number, team: string) => string;
}) {
  const { user, openAuthModal } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: XiResult }>();
  const userId = user?.id;
  const key = JSON.stringify([userId, season, topFive, attempt]);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const save = (result: XiResult) => {
      if (!controller.signal.aborted) setLoaded({ key, result });
    };
    requestEuropeanXI(season, topFive, userId, controller.signal).then(
      data => save({ data }),
      error => save({ error: error instanceof Error ? error : new Error("Could not load European XI.") }),
    );
    return () => controller.abort();
  }, [season, topFive, userId, key, user]);

  const result = loaded?.key === key ? loaded.result : undefined;
  const xi = useMemo(
    () => (result && "data" in result ? buildEuropeanXI(result.data) : null),
    [result],
  );

  return (
    <section aria-label="European XI" className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xl font-semibold tracking-tight">European XI</h2>
          <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-bold text-accent-foreground">4-3-3</span>
          {xi?.averageRating !== null && xi?.averageRating !== undefined && (
            <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-bold tabular-nums text-primary">
              Avg {formatRating(xi.averageRating)}
            </span>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={topFive}
            className="size-4 accent-primary"
            onChange={e => onToggleTopFive(e.target.checked)}
          />
          Top five leagues only
        </label>
      </div>

      {!result ? (
        <p className="p-6 text-sm text-muted-foreground" role="status">Building European XI…</p>
      ) : "error" in result ? (
        <div className="space-y-3 p-6">
          <p role="alert" className="text-sm text-destructive">{result.error.message}</p>
          {result.error instanceof RankingsError && result.error.status === 401 && (
            <Button onClick={() => openAuthModal("signin")} className="mr-2">Sign in again</Button>
          )}
          <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>Retry</Button>
        </div>
      ) : !xi || (!xi.goalkeeper && !xi.defense.length && !xi.midfield.length && !xi.attack.length) ? (
        <p className="p-6 text-sm text-muted-foreground">No ranked players available for this selection.</p>
      ) : (
        <div className="p-3 sm:p-5">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,#163824_0%,#112b1c_50%,#163824_100%)] px-3 py-6 sm:px-8 sm:py-8">
            <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-xl border border-white/15">
              <div className="absolute inset-x-[24%] top-0 h-[14%] border border-t-0 border-white/15" />
              <div className="absolute inset-x-0 top-1/2 border-t border-white/15" />
              <div className="absolute left-1/2 top-1/2 aspect-square h-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />
              <div className="absolute inset-x-[24%] bottom-0 h-[14%] border border-b-0 border-white/15" />
            </div>

            <div className="relative z-10 flex flex-col gap-7 sm:gap-9">
              <div className="grid grid-cols-3 items-start justify-items-center gap-2">
                {xi.attack.map(slot => (
                  <PitchPlayer
                    key={slot.player.player_id}
                    slot={slot}
                    playerHref={playerHref}
                    className={slot.role === "ST" ? "-translate-y-1 sm:-translate-y-2" : ""}
                  />
                ))}
              </div>

              <div className="grid grid-cols-3 items-start justify-items-center gap-2">
                {xi.midfield.map(slot => (
                  <PitchPlayer
                    key={slot.player.player_id}
                    slot={slot}
                    playerHref={playerHref}
                    className={slot.role === "CAM" ? "-translate-y-1.5 sm:-translate-y-3" : "translate-y-1"}
                  />
                ))}
              </div>

              <div className="grid grid-cols-4 items-start justify-items-center gap-1.5 sm:gap-3">
                {xi.defense.map(slot => (
                  <PitchPlayer
                    key={slot.player.player_id}
                    slot={slot}
                    playerHref={playerHref}
                    className={slot.role === "LB" || slot.role === "RB" ? "-translate-y-1 sm:-translate-y-2" : ""}
                  />
                ))}
              </div>

              {xi.goalkeeper && (
                <div className="flex justify-center">
                  <PitchPlayer slot={xi.goalkeeper} playerHref={playerHref} />
                </div>
              )}
            </div>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            4-3-3 from highest-rated players per slot: 1 GK, 2 CB, 2 FB/WB, 2 DM/CM, 1 CAM, 2 Winger, 1 ST. Ratings are calculated scores divided by 10.
          </p>
        </div>
      )}
    </section>
  );
}
