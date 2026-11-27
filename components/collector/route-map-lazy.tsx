"use client";

import dynamic from "next/dynamic";

/** Chargement côté client uniquement (Leaflet a besoin de `window`) */
export const RouteMapLazy = dynamic(() => import("./route-map").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center rounded-2xl bg-stone-100">Chargement de la carte…</div>,
});
