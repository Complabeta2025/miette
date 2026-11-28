"use client";

import { useEffect } from "react";
import { setSyncOwner } from "@/lib/client/sync-queue";

/** Déclare le compte connecté à la file hors ligne (cloisonnement par compte sur l'appareil) */
export function SyncOwner({ userId }: { userId: string }) {
  useEffect(() => {
    setSyncOwner(userId);
    return () => setSyncOwner(undefined);
  }, [userId]);
  return null;
}
