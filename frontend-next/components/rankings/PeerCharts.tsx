"use client";

import { useMemo } from "react";
import { cohortPath, positions, type PlayerStats, type Rankings } from "@/lib/api/rankings";
import { measure, measureLabel, percentile, representatives, roleMetrics, type RankedPlayer } from "@/lib/positionAnalysis";
import RankingsResource from "./RankingsResource";

type Record = PlayerStats["records"][number];
function ProfileCharts({ record, rows }: { record: Record; rows: RankedPlayer[] }) {
  const peers = useMemo(() => representatives(rows), [rows]);
  if (!peers.length) return <p className="text-sm text-muted-foreground">No position peers for this season.</p>;
  const metrics = roleMetrics([record]).flatMap(key => {
    const value = measure(record,key);
    if (value === null || value === 0) return [];
    const reference = peers.map(r => measure(r,key)).filter((v): v is number => v !== null);
    const pct = percentile(value, reference);
    return pct === null ? [] : [{ key, pct }];
  });
  const scores = peers.map(r => r.calculated_score).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const bins = Array<number>(20).fill(0);
  const scoreBin = (s: number) => Math.max(0,Math.min(19,Math.floor(s / 50)));
  scores.forEach(s => bins[scoreBin(s)]++);
  const peak = Math.max(1,...bins);
  const current = record.calculated_score;
  const pct = current === null ? null : percentile(current,scores);

  return <div className="grid gap-4 md:grid-cols-2">
    {metrics.length > 0 && <figure className="analytics-panel">
      <figcaption className="font-semibold">Metric percentiles</figcaption>
      <p className="mt-1 text-xs text-muted-foreground">{positions[record.position]} peers · 50 marks the median</p>
      <div className="mt-5 space-y-3">{metrics.map(m => <div key={m.key}>
        <div className="flex justify-between gap-2 text-sm"><span>{measureLabel(m.key)}</span><strong className="tabular-nums">{m.pct}</strong></div>
        <div aria-hidden="true" className="relative mt-2 h-1 rounded bg-muted">
          <span className="absolute left-1/2 -top-1 h-3 border-l border-muted-foreground/60"/>
          <span className="absolute inset-y-0 rounded bg-chart-1/50" style={{width:`${m.pct}%`}}/>
          <span className="absolute -top-1 size-3 -translate-x-1/2 rounded-full border-2 border-card bg-chart-1" style={{left:`${m.pct}%`}}/>
        </div>
      </div>)}</div>
    </figure>}
    {scores.length > 0 && <figure className="analytics-panel">
      <figcaption className="font-semibold">Score distribution</figcaption>
      <p className="mt-1 text-xs text-muted-foreground">{scores.length.toLocaleString()} scored players · {record.position}</p>
      {pct !== null && <p className="mt-3 text-3xl font-bold tracking-tight text-primary">{pct}<span className="ml-1.5 text-xs font-medium tracking-normal text-muted-foreground">percentile</span></p>}
      <div className="mt-4 flex h-24 items-end gap-1 border-b border-border">
        {bins.map((count,i) => <div key={i} title={`${i*50}–${i===19 ? 1000 : i*50+49} points · ${count} players`}
          className={`flex-1 rounded-t-sm ${current !== null && scoreBin(current)===i ? "bg-primary" : "bg-chart-1/60"}`} style={{height:`${count/peak*100}%`}} />)}
      </div><div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>0</span><span>500</span><span>1000</span></div>
      {current !== null && <p className="mt-3 text-xs text-muted-foreground"><span className="mr-2 inline-block size-2 rounded-full bg-primary"/>Player score · {current}</p>}
    </figure>}
  </div>;
}

export default function PeerCharts({record, season}: {record: Record; season: string}) {
  return <RankingsResource<Rankings> path={cohortPath(record.position, season)} loadingLabel="Loading position benchmarks">
    {data => <ProfileCharts record={record} rows={data.players}/>}
  </RankingsResource>;
}
