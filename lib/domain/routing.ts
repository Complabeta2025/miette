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

export interface PlannedTrip {
  stopIds: string[];
  loadKg: number;
  /** km estimés, dépôt → arrêts → dépôt */
  km: number;
}

export interface PlannedRoute {
  vehicleId: string;
  /** Tous les arrêts servis, dans l'ordre de passage (rotations bout à bout) */
  stopIds: string[];
  /** Rotations : le véhicule revient au dépôt se décharger entre deux rotations */
  trips: PlannedTrip[];
  /** Arrêts non servis car leur charge déclarée dépasse à elle seule la capacité du véhicule */
  deferredStopIds: string[];
  /** km estimés au total */
  km: number;
  /** Charge totale servie (toutes rotations) */
  loadKg: number;
  /** Charge maximale embarquée en une rotation : toujours ≤ capacité */
  maxTripKg: number;
  /** Vrai si au moins un arrêt n'a pas pu être servi (décision de l'admin requise) */
  overCapacity: boolean;
}

export interface PlanResult {
  routes: PlannedRoute[];
  totalKg: number;
  totalCapacityKg: number;
  /** Vrai si au moins un arrêt est reporté faute de capacité */
  overCapacity: boolean;
  /** Vrai si le total dépasse une charge unique et impose un déchargement au dépôt */
  needsReload: boolean;
}

/**
 * Découpe un ordre de passage en rotations successives : on remplit le véhicule jusqu'à sa capacité,
 * puis il revient au dépôt se décharger et repart. Un arrêt seul plus lourd que la capacité n'entre
 * dans aucune rotation : il est renvoyé dans `deferred`.
 */
export function splitIntoTrips(
  order: number[],
  kgOf: (idx: number) => number,
  capacityKg: number,
  m: DistanceMatrix,
): { trips: { nodes: number[]; loadKg: number; km: number }[]; deferred: number[] } {
  const deferred: number[] = [];
  const trips: { nodes: number[]; loadKg: number; km: number }[] = [];
  let cur: { nodes: number[]; loadKg: number; km: number } | null = null;
  for (const idx of order) {
    const kg = kgOf(idx);
    if (kg > capacityKg) {
      deferred.push(idx);
      continue;
    }
    if (!cur || cur.loadKg + kg > capacityKg + 1e-9) {
      cur = { nodes: [], loadKg: 0, km: 0 };
      trips.push(cur);
    }
    cur.nodes.push(idx);
    cur.loadKg += kg;
  }
  for (const t of trips) t.km = tourLength(t.nodes, m);
  return { trips, deferred };
}

/**
 * Répartit les arrêts entre véhicules (balayage angulaire autour du dépôt, remplissage
 * jusqu'à capacité), ordonne chaque tournée, puis la découpe en rotations de charge ≤ capacité.
 * Aucune rotation ne dépasse jamais la capacité : un arrêt trop lourd est reporté (`deferredStopIds`).
 *
 * `matrix` : matrice dépôt + arrêts (même ordre que `stops`). Calculée en haversine si absente.
 * Les distances sont des estimations (haversine × détour ou OSRM), pas un itinéraire confirmé.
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

  const kgOf = (idx: number) => stops[idx - 1].kg;
  const routes: PlannedRoute[] = buckets
    .filter((b) => b.nodes.length > 0)
    .map((b) => {
      const { order } = orderStops(
        b.nodes.map((n) => n.idx),
        m,
      );
      const { trips, deferred } = splitIntoTrips(order, kgOf, b.v.capacityKg, m);
      const plannedTrips: PlannedTrip[] = trips.map((t) => ({
        stopIds: t.nodes.map((i) => stops[i - 1].id),
        loadKg: Math.round(t.loadKg * 10) / 10,
        km: Math.round(t.km * 10) / 10,
      }));
      return {
        vehicleId: b.v.id,
        stopIds: plannedTrips.flatMap((t) => t.stopIds),
        trips: plannedTrips,
        deferredStopIds: deferred.map((i) => stops[i - 1].id),
        km: Math.round(plannedTrips.reduce((s, t) => s + t.km, 0) * 10) / 10,
        loadKg: Math.round(plannedTrips.reduce((s, t) => s + t.loadKg, 0) * 10) / 10,
        maxTripKg: Math.max(0, ...plannedTrips.map((t) => t.loadKg)),
        overCapacity: deferred.length > 0,
      };
    });

  return {
    routes,
    totalKg: Math.round(totalKg * 10) / 10,
    totalCapacityKg,
    overCapacity: routes.some((r) => r.overCapacity),
    needsReload: routes.some((r) => r.trips.length > 1),
  };
}

export function googleMapsUrl(p: Point, mode: "bicycling" | "driving" = "bicycling"): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=${mode}`;
}
export function wazeUrl(p: Point): string {
  return `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
}

/**
 * Contrôle d'un plan avant validation par l'admin : aucune rotation au-delà de la capacité,
 * aucun arrêt reporté non traité. Renvoie la liste des problèmes (vide = plan validable).
 */
export function planViolations(
  stops: { trip: number; estimatedKg: number; status: string; name: string }[],
  capacityKg: number,
): string[] {
  const problems: string[] = [];
  const trips = new Map<number, number>();
  for (const s of stops) {
    if (s.status === "REPORTE") problems.push(`${s.name} est reporté faute de place : annulez-le ou replanifiez-le.`);
    if (s.status === "ANNULE" || s.status === "REPORTE") continue;
    trips.set(s.trip, (trips.get(s.trip) ?? 0) + s.estimatedKg);
  }
  for (const [t, kg] of [...trips].sort((a, b) => a[0] - b[0])) {
    if (kg > capacityKg + 1e-9) problems.push(`Rotation ${t} : ${Math.round(kg * 10) / 10} kg pour ${capacityKg} kg de capacité.`);
  }
  return problems;
}
