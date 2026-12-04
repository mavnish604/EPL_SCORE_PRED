"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { RankingsError, requestRankings } from "@/lib/api/rankings";

type Result<T> = { data: T } | { error: Error };

export default function RankingsResource<T>({ path, loadingLabel, children }: {
  path: string;
  loadingLabel: string;
  children: (data: T) => ReactNode;
}) {
  const { user, openAuthModal } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: Result<T> }>();
  const userId = user?.id;
  const key = JSON.stringify([userId, path, attempt]);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const save = (result: Result<T>) => {
      if (!controller.signal.aborted) setLoaded({ key, result });
    };
    requestRankings<T>(path, userId, controller.signal).then(
      data => save({ data }),
      error => save({ error: error instanceof Error ? error : new Error("Could not load player data.") }),
    );
    return () => controller.abort();
  }, [path, userId, key, user]);

  const result = loaded?.key === key ? loaded.result : undefined;
  if (!result) return <p className="p-6 text-sm text-muted-foreground" role="status">{loadingLabel}…</p>;
  if ("error" in result) return (
    <div className="space-y-3 p-6">
      <p role="alert" className="text-sm text-destructive">{result.error.message}</p>
      {result.error instanceof RankingsError && result.error.status === 401 && (
        <Button onClick={() => openAuthModal("signin")} className="mr-2">Sign in again</Button>
      )}
      <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>Retry</Button>
    </div>
  );
  return <>{children(result.data)}</>;
}
