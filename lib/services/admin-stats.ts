import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { co2Avoided } from "@/lib/domain/co2";
import { addDays, dayToDate } from "@/lib/domain/time";
import type { CategoryCode, DestinationTypeCode, TransportModeCode } from "@/lib/domain/types";
import { getSettings } from "./settings";

/** Indicateurs agrégés en SQL (tient la charge à 50+ boulangeries) sur [from, to] */
export async function dashboardStats(from: string, to: string) {
  const f = dayToDate(from);
  const t = dayToDate(to);
  const settings = await getSettings();

  const [sales, byDayCat, byBakery, byDest, routes, kgByMode] = await Promise.all([
    prisma.pickupDeclaration.aggregate({
      where: { date: { gte: f, lte: t }, mode: "VENTE" },
      _sum: { totalPriceCents: true, estimatedKg: true },
    }),
    prisma.$queryRaw<{ day: string; category: CategoryCode; kg: number }[]>(Prisma.sql`
      SELECT to_char(r.date, 'YYYY-MM-DD') AS day, c.category::text AS category, SUM(c."actualWeightKg")::float AS kg
      FROM "Collection" c
      JOIN "PickupStop" s ON s.id = c."stopId"
      JOIN "Route" r ON r.id = s."routeId"
      WHERE r.date BETWEEN ${f} AND ${t}
      GROUP BY 1, 2 ORDER BY 1`),
    prisma.$queryRaw<{ id: string; name: string; kg: number; stops: number }[]>(Prisma.sql`
      SELECT b.id, b.name, COALESCE(SUM(c."actualWeightKg"), 0)::float AS kg, COUNT(DISTINCT s.id)::int AS stops
      FROM "Bakery" b
      LEFT JOIN "PickupStop" s ON s."bakeryId" = b.id AND s.status = 'COLLECTE'
        AND s."routeId" IN (SELECT id FROM "Route" WHERE date BETWEEN ${f} AND ${t})
      LEFT JOIN "Collection" c ON c."stopId" = s.id
      WHERE b.active
      GROUP BY b.id, b.name ORDER BY kg DESC`),
    prisma.$queryRaw<{ type: DestinationTypeCode | null; kg: number }[]>(Prisma.sql`
      SELECT d.type::text AS type, SUM(c."actualWeightKg")::float AS kg
      FROM "Collection" c
      JOIN "PickupStop" s ON s.id = c."stopId"
      JOIN "Route" r ON r.id = s."routeId"
      LEFT JOIN "Destination" d ON d.id = c."destinationId"
      WHERE r.date BETWEEN ${f} AND ${t}
      GROUP BY 1`),
    prisma.$queryRaw<{ mode: TransportModeCode; routes: number; km: number }[]>(Prisma.sql`
      SELECT co."transportMode"::text AS mode, COUNT(*)::int AS routes, COALESCE(SUM(r."distanceKm"), 0)::float AS km
      FROM "Route" r JOIN "Collector" co ON co.id = r."collectorId"
      WHERE r.date BETWEEN ${f} AND ${t} AND r.status <> 'PLANIFIEE'
      GROUP BY 1`),
    prisma.$queryRaw<{ mode: TransportModeCode; kg: number }[]>(Prisma.sql`
      SELECT co."transportMode"::text AS mode, COALESCE(SUM(c."actualWeightKg"), 0)::float AS kg
      FROM "Collection" c
      JOIN "PickupStop" s ON s.id = c."stopId"
      JOIN "Route" r ON r.id = s."routeId"
      JOIN "Collector" co ON co.id = r."collectorId"
      WHERE r.date BETWEEN ${f} AND ${t}
      GROUP BY 1`),
  ]);

  // Série quotidienne complète (jours sans collecte = 0)
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const daily = days.map((day) => {
    const row: Record<string, string | number> = { day, PAIN: 0, VIENNOISERIE: 0, PATISSERIE: 0, AUTRE: 0 };
    for (const r of byDayCat.filter((x) => x.day === day)) row[r.category] = Math.round(r.kg * 10) / 10;
    return row;
  });

  const byCategory: Record<CategoryCode, number> = { PAIN: 0, VIENNOISERIE: 0, PATISSERIE: 0, AUTRE: 0 };
  for (const r of byDayCat) byCategory[r.category] += r.kg;

  const totalKg = byDayCat.reduce((s, r) => s + r.kg, 0);
  const routeCount = routes.reduce((s, r) => s + r.routes, 0);
  const totalKm = routes.reduce((s, r) => s + r.km, 0);
  const co2 = routes.reduce((s, r) => s + co2Avoided(kgByMode.find((k) => k.mode === r.mode)?.kg ?? 0, r.km, r.mode, settings), 0);

  return {
    totalKg: Math.round(totalKg * 10) / 10,
    routeCount,
    totalKm: Math.round(totalKm * 10) / 10,
    kgPerKm: totalKm > 0 ? Math.round((totalKg / totalKm) * 10) / 10 : null,
    co2Kg: Math.round(co2),
    co2Factor: settings.co2PerKgFood,
    salesCents: sales._sum.totalPriceCents ?? 0,
    salesKg: Math.round((sales._sum.estimatedKg ?? 0) * 10) / 10,
    daily,
    byCategory,
    byBakery: byBakery.map((b) => ({ ...b, kg: Math.round(b.kg * 10) / 10 })),
    byDestination: byDest.map((d) => ({ type: d.type, kg: Math.round(d.kg * 10) / 10 })),
  };
}

/** État des déclarations d'un jour pour toutes les boulangeries actives */
export async function declarationStatus(day: string) {
  const bakeries = await prisma.bakery.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    include: { declarations: { where: { date: dayToDate(day) } }, closures: { where: { date: dayToDate(day) } } },
  });
  return bakeries.map((b) => ({
    id: b.id,
    name: b.name,
    closed: b.closedDays.includes(dayToDate(day).getUTCDay()) || b.closures.length > 0,
    exceptionalClosure: b.closures[0]?.reason ?? (b.closures.length > 0 ? "" : null),
    status: b.declarations.length === 0 ? ("MANQUANTE" as const) : b.declarations.some((d) => d.nothingToDeclare) ? ("RIEN" as const) : ("DECLAREE" as const),
    kg: Math.round(b.declarations.reduce((s, d) => s + d.estimatedKg, 0) * 10) / 10,
  }));
}
