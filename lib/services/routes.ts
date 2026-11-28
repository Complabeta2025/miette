import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { planRoutes } from "@/lib/domain/routing";
import { dayToDate, parisDay, isBeforeCutoff } from "@/lib/domain/time";
import { distanceMatrix } from "@/lib/routing";
import { getSettings } from "./settings";

export class RouteLockedError extends Error {}

/** Charge estimée par boulangerie pour un jour (déclarations non nulles) */
export async function declaredLoads(day: string) {
  const decls = await prisma.pickupDeclaration.findMany({
    where: { date: dayToDate(day), nothingToDeclare: false, estimatedKg: { gt: 0 }, bakery: { active: true } },
    include: { bakery: true },
  });
  const byBakery = new Map<string, { bakery: (typeof decls)[number]["bakery"]; kg: number }>();
  for (const d of decls) {
    const cur = byBakery.get(d.bakeryId) ?? { bakery: d.bakery, kg: 0 };
    cur.kg += d.estimatedKg;
    byBakery.set(d.bakeryId, cur);
  }
  return [...byBakery.values()].map((x) => ({ ...x, kg: Math.round(x.kg * 10) / 10 }));
}

/**
 * (Re)génère les tournées d'un jour à partir des déclarations.
 * Refuse si une tournée du jour a déjà démarré. Remplace les tournées encore « planifiées ».
 */
export async function generateRoutes(day: string, actorId: string | null) {
  const date = dayToDate(day);
  const existing = await prisma.route.findMany({ where: { date } });
  if (existing.some((r) => r.status !== "PLANIFIEE")) {
    throw new RouteLockedError("Une tournée de ce jour a déjà démarré : elle ne peut plus être recalculée.");
  }
  const [settings, collectors, loads] = await Promise.all([
    getSettings(),
    prisma.collector.findMany({ where: { active: true, user: { active: true } }, orderBy: { id: "asc" } }),
    declaredLoads(day),
  ]);
  if (collectors.length === 0) throw new Error("Aucun collecteur actif.");

  const depot = { lat: settings.depotLat, lng: settings.depotLng };
  const mode = collectors[0].transportMode;
  const detour = mode === "VELO_CARGO" ? settings.detourVeloCargo : settings.detourUtilitaire;
  const stops = loads.map((l) => ({ id: l.bakery.id, lat: l.bakery.lat, lng: l.bakery.lng, kg: l.kg }));
  const { matrix, source } = await distanceMatrix(depot, stops, mode, detour);
  const plan =
    stops.length > 0
      ? planRoutes(depot, stops, collectors.map((c) => ({ id: c.id, capacityKg: c.capacityKg })), { matrix })
      : { routes: [], totalKg: 0, totalCapacityKg: 0, overCapacity: false };

  return prisma.$transaction(async (tx) => {
    await tx.route.deleteMany({ where: { date, status: "PLANIFIEE" } });
    const created = [];
    for (const r of plan.routes) {
      const kgOf = (id: string) => stops.find((s) => s.id === id)!.kg;
      let order = 0;
      const stopRows = [
        ...r.trips.flatMap((t, ti) => t.stopIds.map((bakeryId) => ({ bakeryId, order: ++order, trip: ti + 1, status: "A_FAIRE" as const }))),
        ...r.deferredStopIds.map((bakeryId) => ({ bakeryId, order: ++order, trip: 0, status: "REPORTE" as const })),
      ];
      const route = await tx.route.create({
        data: {
          date,
          collectorId: r.vehicleId,
          estimatedKg: r.loadKg,
          distanceKm: r.km,
          stops: { create: stopRows.map((x) => ({ ...x, estimatedKg: kgOf(x.bakeryId) })) },
        },
      });
      created.push(route);
      await appendAudit(tx, {
        actorId,
        action: "TOURNEE_GENEREE",
        entity: "Route",
        entityId: route.id,
        payload: {
          day,
          stops: r.stopIds.length,
          trips: r.trips.map((t) => ({ kg: t.loadKg, stops: t.stopIds.length })),
          deferred: r.deferredStopIds,
          km: r.km,
          kg: r.loadKg,
          distances: source,
          distancesAreEstimates: true,
        },
      });
    }
    return { routes: created, plan, source };
  });
}

/** Si des tournées planifiées existent pour ce jour, les recalcule (après une nouvelle déclaration) */
export async function refreshPlannedRoutes(day: string, actorId: string | null) {
  const routes = await prisma.route.findMany({ where: { date: dayToDate(day) } });
  if (routes.length === 0 || routes.some((r) => r.status !== "PLANIFIEE")) return;
  await generateRoutes(day, actorId);
}

/**
 * Génération automatique : une fois passée l'heure limite la plus tardive des boulangeries,
 * crée les tournées du jour si elles n'existent pas encore.
 */
export async function ensureTodayRoutes(now = new Date()) {
  const day = parisDay(now);
  const count = await prisma.route.count({ where: { date: dayToDate(day) } });
  if (count > 0) return;
  const bakeries = await prisma.bakery.findMany({ where: { active: true }, select: { declarationCutoff: true } });
  const latest = bakeries.map((b) => b.declarationCutoff).sort().at(-1) ?? "17:00";
  if (isBeforeCutoff(latest, now)) return;
  await generateRoutes(day, null);
}
