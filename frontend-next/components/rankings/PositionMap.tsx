"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { cohortPath, positions, type Position, type Rankings } from "@/lib/api/rankings";
import { projectPosition, measureLabel, type RankedPlayer } from "@/lib/positionAnalysis";
import RankingsResource from "./RankingsResource";
import PlayerPortrait from "./PlayerPortrait";

const PlayerCloud = dynamic(() => import("./PlayerCloud"), { ssr:false });

function MapContent({rows, playerHref}: { rows:RankedPlayer[]; playerHref:(id:number,team:string)=>string }) {
  const model=useMemo(()=>projectPosition(rows),[rows]);
  const [index,setIndex]=useState(0);
  if(!model) return <p className="p-5 text-sm text-muted-foreground">Too little variation in the available stats to map this position.</p>;
  const active=model.points[index] ? index : 0;
  const player=model.points[active].player;
  return <>
    <div className="grid border-t border-border md:grid-cols-[1fr_15rem]">
      <div className="min-w-0 bg-muted/30">
        <PlayerCloud model={model} active={active} select={setIndex}/>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 text-xs text-muted-foreground">
          <strong>Score</strong>{[["bg-muted-foreground","Below 400 / unrated"],["bg-chart-1","400–749"],["bg-primary","750+"]].map(([color,text])=>
            <span key={text}><i className={`mr-1.5 inline-block size-2 rounded-full ${color}`}/>{text}</span>)}
        </div>
      </div>
      <div className="flex flex-col justify-center gap-3 border-t border-border p-5 md:border-l md:border-t-0">
        <label className="grid gap-1 text-xs text-muted-foreground">Inspect player
          <select value={active} onChange={e=>setIndex(Number(e.target.value))} className="min-w-0 rounded-lg border bg-background p-2 text-sm text-foreground">
            {model.points.map(({player:p},i)=><option key={p.player_id} value={i}>{p.player_name} · {p.team}</option>)}
          </select>
        </label>
        <PlayerPortrait key={player.player_id} compact name={player.player_name} team={player.team}/>
        <div><p className="text-xl font-bold tracking-tight">{player.player_name}</p><p className="text-sm text-muted-foreground">{player.team}</p></div>
        <p className="text-2xl font-semibold tabular-nums text-primary">{player.calculated_score ?? "—"} <span className="text-xs text-muted-foreground">/ 1000</span></p>
        <Link className="text-sm font-semibold underline underline-offset-4" href={playerHref(player.player_id,player.team)}>View player stats</Link>
      </div>
    </div>
    <details className="border-t px-5 py-3 text-xs leading-relaxed text-muted-foreground">
      <summary className="cursor-pointer">{model.points.length.toLocaleString()} players · {Math.round(100*model.variance.reduce((a,b)=>a+b,0))}% of variation shown</summary>
      <p className="mt-2">Nearby dots have similar role stats. Each player uses their highest-minute club record in this selection. Counts are converted to per 90, extremes capped at the 2nd and 98th percentiles, and each metric standardized. Missing values use the cohort mean.{model.excluded>0 && ` ${model.excluded} players lacked usable metrics.`}</p>
      <p className="mt-1">{model.metrics.map(measureLabel).join(" · ")}</p>
      <p className="mt-1">{model.variance.map((v,i)=>`PC${i+1} · ${(100*v).toFixed(1)}%`).join("　")}</p>
    </details>
  </>;
}
export default function PositionMap({position,season,topFive,playerHref}: {
  position:Position; season:string; topFive:boolean; playerHref:(id:number,team:string)=>string;
}) {
  return <section aria-label="Position map" className="overflow-hidden rounded-2xl border bg-card">
    <header className="p-5"><h2 className="text-xl font-semibold tracking-tight">{positions[position]} map</h2>
      <p className="mt-1 text-sm text-muted-foreground">One dot per player. Drag to rotate, scroll to zoom.</p></header>
    <RankingsResource<Rankings> path={cohortPath(position,season,topFive)} loadingLabel="Loading position map">
      {data=><MapContent key={position+topFive} rows={data.players} playerHref={playerHref}/>}
    </RankingsResource>
  </section>;
}
