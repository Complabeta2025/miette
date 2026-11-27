"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer } from "react-leaflet";
import { googleMapsUrl, wazeUrl } from "@/lib/domain/routing";

export interface MapStop {
  id: string;
  order: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  done: boolean;
  href?: string;
  label?: string;
}

function numberIcon(n: number | string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;width:32px;height:32px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

/** Carte Leaflet de la tournée : dépôt, arrêts numérotés et tracé (vol d'oiseau) */
export function RouteMap({
  depot,
  stops,
  height = "70dvh",
  mode = "bicycling",
}: {
  depot: { lat: number; lng: number; name: string };
  stops: MapStop[];
  height?: string;
  mode?: "bicycling" | "driving";
}) {
  const pts: [number, number][] = [[depot.lat, depot.lng], ...stops.map((s) => [s.lat, s.lng] as [number, number])];
  const bounds = L.latLngBounds(pts.length > 1 ? pts : [[48.84, 2.35], [48.88, 2.4]]);
  return (
    <div style={{ height }} className="overflow-hidden rounded-2xl border border-stone-300">
      <MapContainer bounds={bounds} boundsOptions={{ padding: [30, 30] }} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <Polyline positions={[...pts, pts[0]]} pathOptions={{ color: "#9a5512", weight: 4, opacity: 0.7, dashArray: "6 8" }} />
        <Marker position={[depot.lat, depot.lng]} icon={numberIcon("D", "#1c1917")}>
          <Popup>
            <strong>{depot.name}</strong>
            <br />
            Départ et retour
          </Popup>
        </Marker>
        {stops.map((s) => (
          <Marker key={s.id} position={[s.lat, s.lng]} icon={numberIcon(s.order, s.done ? "#15803d" : "#9a5512")}>
            <Popup>
              <strong>
                {s.order}. {s.name}
              </strong>
              <br />
              {s.address}
              {s.label && (
                <>
                  <br />
                  {s.label}
                </>
              )}
              <br />
              <a href={googleMapsUrl(s, mode)} target="_blank" rel="noopener noreferrer">Google Maps</a>
              {" · "}
              <a href={wazeUrl(s)} target="_blank" rel="noopener noreferrer">Waze</a>
              {s.href && (
                <>
                  {" · "}
                  <a href={s.href}>Fiche arrêt</a>
                </>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
