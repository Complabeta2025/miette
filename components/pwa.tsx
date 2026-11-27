"use client";

import { useEffect } from "react";

/** Enregistre le service worker (production uniquement) */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((e) => console.warn("Service worker non enregistré", e));
  }, []);
  return null;
}

/** À la page de connexion : purge des pages mises en cache pour le compte précédent */
export function ClearPageCache() {
  useEffect(() => {
    navigator.serviceWorker?.controller?.postMessage("clear-pages");
    if ("caches" in window) caches.delete("miette-pages").catch(() => {});
  }, []);
  return null;
}
