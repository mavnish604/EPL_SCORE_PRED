"use client";

import portraits from "@/data/player-portraits.json";
import benchmarkPortraits from "@/data/benchmark-portraits.json";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export default function PlayerPortrait({ name, team, compact = false, eager = false, historical = false }: {
  name: string;
  team: string;
  compact?: boolean;
  eager?: boolean;
  historical?: boolean;
}) {
  const slug = name.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const localFooty = Object.hasOwn(portraits,slug) ? `/players/footylogos/${portraits[slug as keyof typeof portraits]}.webp` : null;
  const localBenchmark = Object.hasOwn(benchmarkPortraits,slug) ? benchmarkPortraits[slug as keyof typeof benchmarkPortraits] : null;
  const local = localFooty ?? localBenchmark;
  const [failedLocal,setFailedLocal] = useState<string | null>(null);
  const useLocal = local && failedLocal !== local;
  const [remote, setImage] = useState<string | null>(null);
  const image = useLocal ? local : remote;
  const credit = localFooty ? "FootyLogos" : "TheSportsDB";
  const figure = useRef<HTMLElement>(null);
  useEffect(() => {
    if (useLocal || !team) return;
    const controller = new AbortController();
    async function load(attempt = 0) {
      try {
        const query = new URLSearchParams({ name, team });
        if (historical) query.set("historical", "1");
        const res = await fetch(`/api/player-portrait?${query}`, { signal: controller.signal });
        if (res.status === 503 && attempt === 0) {
          await new Promise(resolve => setTimeout(resolve, 700));
          if (!controller.signal.aborted) return load(1);
          return;
        }
        if (!res.ok) return;
        const body = await res.json();
        if (!controller.signal.aborted) setImage(body.image);
      } catch {
        // Portraits are optional. Keep the initials visible when the provider is offline.
      }
    }
    if (eager) {
      void load();
      return () => controller.abort();
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    if (figure.current) observer.observe(figure.current);
    return () => { observer.disconnect(); controller.abort(); };
  }, [name, team, useLocal, eager, historical]);
  const initials = name.split(/\s+/).filter((_, i, words) => i === 0 || i === words.length - 1)
    .map(word => word[0]).join("");
  return (
    <figure ref={figure} title={compact && image ? `Photo from ${credit}` : undefined} className="shrink-0">
      <div className={compact ? "grid size-11 place-items-center overflow-hidden rounded-full bg-accent" : "grid h-28 w-28 place-items-center overflow-hidden rounded-2xl border border-border bg-accent sm:h-36 sm:w-36"}>
        {image ? <Image unoptimized src={image} alt={name} width={144} height={144}
          className="h-full w-full object-cover object-top" onError={() => useLocal ? setFailedLocal(local) : setImage(null)} />
          : <span aria-hidden="true" className={compact ? "text-sm font-bold text-primary" : "text-4xl font-bold tracking-tighter text-primary"}>{initials}</span>}
      </div>
      {image && !compact && team && <figcaption className="mt-1 text-xs text-muted-foreground">
        Photo · <a className="underline" href={useLocal ? "https://www.footylogos.com/player-pngs" : "https://www.thesportsdb.com/"}>{credit}</a>
      </figcaption>}
    </figure>
  );
}
