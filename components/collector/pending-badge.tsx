"use client";

import { useEffect, useState } from "react";
import { onQueueChange, pending } from "@/lib/client/sync-queue";

/** Indique qu'un enlèvement de cet arrêt attend la synchronisation */
export function PendingBadge({ stopId }: { stopId: string }) {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const check = async () => setWaiting((await pending()).some((q) => !q.rejected && q.url.endsWith(`/arrets/${stopId}`)));
    check();
    return onQueueChange(check);
  }, [stopId]);
  if (!waiting) return null;
  return <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Saisi hors ligne · en attente</span>;
}
