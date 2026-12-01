"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export default function PlayerPortrait({ name, team }: { name: string; team: string }) {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const query = new URLSearchParams({ name, team });
        const res = await fetch(`/api/player-portrait?${query}`, { signal: controller.signal });
        if (!res.ok) return;
        const body = await res.json();
        if (!controller.signal.aborted) setImage(body.image);
      } catch {
        // Portraits are optional. Keep the initials visible when the provider is offline.
      }
    }
    void load();
    return () => controller.abort();
  }, [name, team]);
  const initials = name.split(/\s+/).filter((_, i, words) => i === 0 || i === words.length - 1)
    .map(word => word[0]).join("");
  return (
    <figure className="shrink-0">
      <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-2xl border border-border bg-accent sm:h-36 sm:w-36">
        {image ? <Image unoptimized src={image} alt={name} width={144} height={144}
          className="h-full w-full object-cover object-top" onError={() => setImage(null)} />
          : <span aria-hidden="true" className="text-4xl font-bold tracking-tighter text-primary">{initials}</span>}
      </div>
      {image && <figcaption className="mt-1 text-xs text-muted-foreground">
        Photo · <a className="underline" href="https://www.thesportsdb.com/">TheSportsDB</a>
      </figcaption>}
    </figure>
  );
}
