"use client";

import { useEffect } from "react";

/**
 * Précharge les pages de la tournée pour qu'elles soient en cache (service worker)
 * avant de partir : elles restent consultables sans réseau.
 */
export function OfflinePrefetch({ urls }: { urls: string[] }) {
  useEffect(() => {
    if (!navigator.onLine || !("serviceWorker" in navigator)) return;
    const t = setTimeout(() => {
      for (const u of urls) fetch(u, { credentials: "same-origin" }).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [urls]);
  return null;
}
