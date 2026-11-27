import "server-only";
import { haversineMatrix, type DistanceMatrix, type Point } from "@/lib/domain/routing";
import type { TransportModeCode } from "@/lib/domain/types";

/**
 * Fournisseur de matrice de distances (km). Si OSRM_URL est défini, interroge OSRM
 * (profil vélo ou voiture) ; en cas d'erreur ou sans OSRM, haversine × coefficient de détour.
 */
export async function distanceMatrix(
  depot: Point,
  stops: Point[],
  mode: TransportModeCode,
  detour: number,
): Promise<{ matrix: DistanceMatrix; source: "osrm" | "haversine" }> {
  const base = process.env.OSRM_URL;
  if (base && stops.length > 0) {
    try {
      const profile = mode === "VELO_CARGO" ? "bike" : "driving";
      const coords = [depot, ...stops].map((p) => `${p.lng},${p.lat}`).join(";");
      const res = await fetch(`${base.replace(/\/$/, "")}/table/v1/${profile}/${coords}?annotations=distance`, {
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = (await res.json()) as { code: string; distances?: (number | null)[][] };
        if (json.code === "Ok" && json.distances) {
          return { matrix: json.distances.map((row) => row.map((m) => (m ?? 1e9) / 1000)), source: "osrm" };
        }
      }
      console.warn("[routing] OSRM indisponible, repli sur haversine");
    } catch (e) {
      console.warn("[routing] OSRM en erreur, repli sur haversine", e);
    }
  }
  return { matrix: haversineMatrix(depot, stops, detour), source: "haversine" };
}
