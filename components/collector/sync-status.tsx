"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { discard, flush, onQueueChange, pending } from "@/lib/client/sync-queue";
import type { QueuedAction } from "@/lib/client/sync-core";
import { Button } from "@/components/ui/button";

/** Bandeau : état du réseau et actions en attente de synchronisation */
export function SyncStatus() {
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<QueuedAction[]>([]);

  const refresh = useCallback(async () => setQueue(await pending()), []);

  useEffect(() => {
    setOnline(navigator.onLine);
    refresh();
    const up = () => {
      setOnline(true);
      flush();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const off = onQueueChange(refresh);
    const t = setInterval(() => navigator.onLine && flush(), 30_000);
    if (navigator.onLine) flush();
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      off();
      clearInterval(t);
    };
  }, [refresh]);

  const rejected = queue.filter((q) => q.rejected);
  const waiting = queue.filter((q) => !q.rejected);
  if (online && queue.length === 0) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-3" role="status" aria-live="polite">
      <div className={`rounded-xl border-2 p-3 text-sm font-semibold ${online ? "border-amber-400 bg-amber-50 text-amber-950" : "border-stone-500 bg-stone-800 text-white"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            {!online && <CloudOff className="h-5 w-5" aria-hidden />}
            {!online ? "Hors ligne" : "En ligne"}
            {waiting.length > 0 && ` · ${waiting.length} enlèvement${waiting.length > 1 ? "s" : ""} en attente de synchro`}
          </span>
          {online && waiting.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => flush()}>
              <RefreshCw className="h-4 w-4" aria-hidden /> Synchroniser
            </Button>
          )}
        </div>
        {online &&
          rejected.map((q) => (
            <p key={q.id} className="mt-2 flex items-center justify-between gap-2 font-normal">
              <span>Refusé : {q.lastError}</span>
              <Button size="sm" variant="ghost" onClick={() => discard(q.id)}>Ignorer</Button>
            </p>
          ))}
      </div>
    </div>
  );
}
