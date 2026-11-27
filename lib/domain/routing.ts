/**
 * Optimisation de tournée (sans dépendance externe).
 *
 * 1. Répartition multi-collecteurs : algorithme de balayage (« sweep ») autour du dépôt,
 *    en remplissant chaque véhicule jusqu'à sa capacité.
 * 2. Ordonnancement de chaque tournée : plus proche voisin depuis le dépôt, puis amélioration 2-opt.
 *    La tournée part du dépôt et y revient.
 *
 * Les distances viennent d'une matrice (km). Par défaut : haversine × coefficient de détour ;
 * un fournisseur OSRM peut fournir une matrice routière réelle (voir lib/routing).
 */

export interface Point {
  lat: number;
  lng: number;
}

export interface StopInput extends Point {
  id: string;
  kg: number;
}

export interface VehicleInput {
  id: string;
  capacityKg: number;
}

export type DistanceMatrix = number[][];

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: Point, b: Point): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Matrice de distances ; l'indice 0 est le dépôt, puis les arrêts dans l'ordre donné */
export function haversineMatrix(depot: Point, stops: Point[], detour = 1.3): DistanceMatrix {
  const pts = [depot, ...stops];
  return pts.map((a) => pts.map((b) => haversineKm(a, b) * detour));
}

/** Longueur d'un circuit dépôt → tour → dépôt (indices de matrice, sans le 0) */
export function tourLength(tour: number[], m: DistanceMatrix): number {
  if (tour.length === 0) return 0;
  let d = m[0][tour[0]];
  for (let i = 0; i < tour.length - 1; i++) d += m[tour[i]][tour[i + 1]];
  return d + m[tour[tour.length - 1]][0];
}

/** Plus proche voisin depuis le dépôt (indice 0) sur les nœuds donnés */
export function nearestNeighbor(nodes: number[], m: DistanceMatrix): number[] {
  const remaining = new Set(nodes);
  const tour: number[] = [];
  let current = 0;
  while (remaining.size > 0) {
    let best = -1;
    let bestD = Infinity;
    for (const n of remaining) {
      if (m[current][n] < bestD) {
        bestD = m[current][n];
        best = n;
      }
    }
    tour.push(best);
    remaining.delete(best);
    current = best;
  }
  return tour;
}

/** Amélioration 2-opt (inversion de segments tant que ça raccourcit le circuit) */
export function twoOpt(tour: number[], m: DistanceMatrix): number[] {
  if (tour.length < 3) return tour;
  let best = [0, ...tour, 0];
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < best.length - 2; i++) {
      for (let k = i + 1; k < best.length - 1; k++) {
        const a = best[i - 1];
        const b = best[i];
        const c = best[k];
        const d = best[k + 1];
        const delta = m[a][c] + m[b][d] - (m[a][b] + m[c][d]);
        if (delta < -1e-9) {
          best = [...best.slice(0, i), ...best.slice(i, k + 1).reverse(), ...best.slice(k + 1)];
          improved = true;
        }
      }
    }
  }
  return best.slice(1, -1);
}

/** Ordonne des arrêts (indices de matrice ≥ 1) : plus proche voisin + 2-opt */
export function orderStops(nodes: number[], m: DistanceMatrix): { order: number[]; km: number } {
  const order = twoOpt(nearestNeighbor(nodes, m), m);
  return { order, km: Math.round(tourLength(order, m) * 10) / 10 };
}

export interface PlannedRoute {
  vehicleId: string;
  stopIds: string[];
  /** km estimés, dépôt → arrêts → dépôt */
  km: number;
  loadKg: number;
  overCapacity: boolean;
}

export interface PlanResult {
  routes: PlannedRoute[];
  totalKg: number;
  totalCapacityKg: number;
  overCapacity: boolean;
}

/**
 * Répartit les arrêts entre véhicules (balayage angulaire autour du dépôt, remplissage
 * jusqu'à capacité), puis ordonne chaque tournée. Si la capacité totale est insuffisante,
 * les arrêts restants sont ajoutés au véhicule le moins chargé et la tournée est marquée
 * `overCapacity` (alerte affichée à l'admin et au collecteur).
 *
 * `matrix` : matrice dépôt + arrêts (même ordre que `stops`). Calculée en haversine si absente.
 */
export function planRoutes(
  depot: Point,
  stops: StopInput[],
  vehicles: VehicleInput[],
  opts: { matrix?: DistanceMatrix; detour?: number } = {},
): PlanResult {
  if (vehicles.length === 0) throw new Error("Aucun collecteur disponible");
  const m = opts.matrix ?? haversineMatrix(depot, stops, opts.detour ?? 1.3);
  const totalKg = stops.reduce((s, x) => s + x.kg, 0);
  const totalCapacityKg = vehicles.reduce((s, v) => s + v.capacityKg, 0);

  // Balayage : tri par angle polaire autour du dépôt
  const indexed = stops.map((s, i) => ({
    ...s,
    idx: i + 1,
    angle: Math.atan2(s.lat - depot.lat, s.lng - depot.lng),
  }));
  indexed.sort((a, b) => a.angle - b.angle);

  const buckets: { v: VehicleInput; nodes: typeof indexed; load: number }[] = vehicles.map((v) => ({
    v,
    nodes: [],
    load: 0,
  }));

  if (vehicles.length === 1) {
    buckets[0].nodes = indexed;
    buckets[0].load = totalKg;
  } else {
    let vi = 0;
    const leftovers: typeof indexed = [];
    for (const s of indexed) {
      while (vi < buckets.length && buckets[vi].load + s.kg > buckets[vi].v.capacityKg && buckets[vi].nodes.length > 0) {
        vi++;
      }
      if (vi >= buckets.length) {
        leftovers.push(s);
        continue;
      }
      buckets[vi].nodes.push(s);
      buckets[vi].load += s.kg;
    }
    for (const s of leftovers) {
      const target = buckets.reduce((a, b) => (a.load - a.v.capacityKg <= b.load - b.v.capacityKg ? a : b));
      target.nodes.push(s);
      target.load += s.kg;
    }
  }

  const routes: PlannedRoute[] = buckets
    .filter((b) => b.nodes.length > 0)
    .map((b) => {
      const { order, km } = orderStops(
        b.nodes.map((n) => n.idx),
        m,
      );
      const loadKg = Math.round(b.load * 10) / 10;
      return {
        vehicleId: b.v.id,
        stopIds: order.map((i) => stops[i - 1].id),
        km,
        loadKg,
        overCapacity: loadKg > b.v.capacityKg,
      };
    });

  return {
    routes,
    totalKg: Math.round(totalKg * 10) / 10,
    totalCapacityKg,
    overCapacity: totalKg > totalCapacityKg || routes.some((r) => r.overCapacity),
  };
}

/** Liens de navigation externes */
export function googleMapsUrl(p: Point, mode: "bicycling" | "driving" = "bicycling"): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=${mode}`;
}
export function wazeUrl(p: Point): string {
  return `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
}
