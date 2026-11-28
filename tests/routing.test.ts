import { describe, expect, it } from "vitest";
import { haversineKm, haversineMatrix, nearestNeighbor, orderStops, planRoutes, tourLength, twoOpt } from "@/lib/domain/routing";

const depot = { lat: 48.8612, lng: 2.3797 };

describe("distances", () => {
  it("haversine Bastille → République ≈ 1,7 km", () => {
    const d = haversineKm({ lat: 48.8532, lng: 2.3692 }, { lat: 48.8674, lng: 2.3637 });
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(1.8);
  });
});

describe("ordonnancement", () => {
  // Points sur une ligne : l'optimum est 1-2-3-4 (ou l'inverse)
  const m = [
    [0, 1, 2, 3, 4],
    [1, 0, 1, 2, 3],
    [2, 1, 0, 1, 2],
    [3, 2, 1, 0, 1],
    [4, 3, 2, 1, 0],
  ];
  it("plus proche voisin", () => expect(nearestNeighbor([3, 1, 4, 2], m)).toEqual([1, 2, 3, 4]));
  it("2-opt corrige un circuit croisé", () => {
    const bad = [1, 3, 2, 4];
    const fixed = twoOpt(bad, m);
    expect(tourLength(fixed, m)).toBeLessThan(tourLength(bad, m));
    expect(tourLength(fixed, m)).toBe(8);
  });
  it("orderStops renvoie la distance du circuit", () => expect(orderStops([4, 2, 1, 3], m).km).toBe(8));
});

describe("planRoutes", () => {
  const stops = [
    { id: "a", lat: 48.8556, lng: 2.3741, kg: 20 },
    { id: "b", lat: 48.8657, lng: 2.3784, kg: 25 },
    { id: "c", lat: 48.8648, lng: 2.3682, kg: 15 },
    { id: "d", lat: 48.8713, lng: 2.3607, kg: 10 },
    { id: "e", lat: 48.8493, lng: 2.3782, kg: 22 },
  ];

  it("un seul vélo-cargo, 92 kg : tous les arrêts servis en deux rotations, jamais plus de 80 kg embarqués", () => {
    const r = planRoutes(depot, stops, [{ id: "v1", capacityKg: 80 }]);
    expect(r.routes).toHaveLength(1);
    expect(r.routes[0].stopIds.sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.totalKg).toBe(92);
    expect(r.routes[0].trips.length).toBe(2);
    for (const t of r.routes[0].trips) expect(t.loadKg).toBeLessThanOrEqual(80);
    expect(r.routes[0].maxTripKg).toBeLessThanOrEqual(80);
    expect(r.routes[0].loadKg).toBe(92);
    expect(r.needsReload).toBe(true);
    expect(r.overCapacity).toBe(false);
  });

  it("100 kg de déclarations : déchargement au dépôt puis second chargement, charge totale conservée", () => {
    const hundred = [
      { id: "a", lat: 48.8636, lng: 2.3715, kg: 30 },
      { id: "b", lat: 48.8657, lng: 2.3784, kg: 25 },
      { id: "c", lat: 48.8648, lng: 2.3682, kg: 25 },
      { id: "d", lat: 48.8713, lng: 2.3607, kg: 20 },
    ];
    const r = planRoutes(depot, hundred, [{ id: "v1", capacityKg: 80 }]);
    expect(r.routes[0].loadKg).toBe(100);
    expect(r.routes[0].trips.length).toBe(2);
    expect(r.routes[0].trips.every((t) => t.loadKg <= 80)).toBe(true);
    expect(r.routes[0].trips.flatMap((t) => t.stopIds).sort()).toEqual(["a", "b", "c", "d"]);
    // la distance d'un trajet à deux rotations dépasse celle d'une seule boucle
    expect(r.routes[0].km).toBeGreaterThan(r.routes[0].trips[0].km);
  });

  it("un arrêt seul plus lourd que la capacité est reporté explicitement, pas chargé", () => {
    const r = planRoutes(depot, [{ id: "big", lat: 48.8636, lng: 2.3715, kg: 100 }, { id: "ok", lat: 48.8657, lng: 2.3784, kg: 10 }], [{ id: "v1", capacityKg: 80 }]);
    expect(r.routes[0].deferredStopIds).toEqual(["big"]);
    expect(r.routes[0].stopIds).toEqual(["ok"]);
    expect(r.routes[0].maxTripKg).toBeLessThanOrEqual(80);
    expect(r.overCapacity).toBe(true);
  });

  it("pas d'alerte sous la capacité", () => {
    const r = planRoutes(depot, stops.slice(0, 3), [{ id: "v1", capacityKg: 80 }]);
    expect(r.overCapacity).toBe(false);
  });

  it("deux collecteurs : capacité respectée et tous les arrêts couverts", () => {
    const r = planRoutes(depot, stops, [
      { id: "v1", capacityKg: 60 },
      { id: "v2", capacityKg: 60 },
    ]);
    const all = r.routes.flatMap((x) => x.stopIds).sort();
    expect(all).toEqual(["a", "b", "c", "d", "e"]);
    for (const route of r.routes) expect(route.loadKg).toBeLessThanOrEqual(60);
    expect(r.overCapacity).toBe(false);
  });

  it("la tournée optimisée n'est pas plus longue que l'ordre naïf", () => {
    const m = haversineMatrix(depot, stops);
    const r = planRoutes(depot, stops, [{ id: "v1", capacityKg: 500 }], { matrix: m });
    const naive = tourLength([1, 2, 3, 4, 5], m);
    expect(r.routes[0].km).toBeLessThanOrEqual(Math.round(naive * 10) / 10);
  });

  it("passe à l'échelle : 50 boulangeries, 4 collecteurs", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({
      id: `s${i}`,
      lat: 48.85 + ((i * 37) % 100) / 2000,
      lng: 2.35 + ((i * 53) % 100) / 1500,
      kg: 5 + (i % 7),
    }));
    const t0 = Date.now();
    const r = planRoutes(depot, many, ["v1", "v2", "v3", "v4"].map((id) => ({ id, capacityKg: 120 })));
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(r.routes.flatMap((x) => x.stopIds)).toHaveLength(50);
  });
});

import { planViolations } from "@/lib/domain/routing";

describe("validation du plan par l'admin", () => {
  it("bloque une rotation au-delà de la capacité et un arrêt reporté non traité", () => {
    const p = planViolations(
      [
        { trip: 1, estimatedKg: 50, status: "A_FAIRE", name: "A" },
        { trip: 1, estimatedKg: 40, status: "A_FAIRE", name: "B" },
        { trip: 0, estimatedKg: 100, status: "REPORTE", name: "C" },
      ],
      80,
    );
    expect(p).toHaveLength(2);
  });
  it("accepte deux rotations sous la capacité ; un arrêt annulé ne compte plus", () => {
    expect(
      planViolations(
        [
          { trip: 1, estimatedKg: 60, status: "A_FAIRE", name: "A" },
          { trip: 2, estimatedKg: 40, status: "A_FAIRE", name: "B" },
          { trip: 0, estimatedKg: 100, status: "ANNULE", name: "C" },
        ],
        80,
      ),
    ).toEqual([]);
  });
});
