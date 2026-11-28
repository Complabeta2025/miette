"use client";

import { useEffect, useState } from "react";
import { RouteMapLazy } from "./route-map-lazy";
import type { MapStop } from "./route-map";

/** Carte affichée seulement sur grand écran (évite de charger les tuiles sur téléphone) */
export function DesktopMap(props: { depot: { lat: number; lng: number; name: string }; stops: MapStop[]; mode: "bicycling" | "driving" }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  if (!wide) return null;
  return <RouteMapLazy {...props} height="calc(100dvh - 11rem)" />;
}
