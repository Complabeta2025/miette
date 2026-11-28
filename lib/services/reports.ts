import "server-only";
import { prisma } from "@/lib/db";
import { co2Avoided } from "@/lib/domain/co2";
import { monthRange } from "@/lib/domain/csv";
import { dateToDay, dayToDate } from "@/lib/domain/time";
import { CATEGORIES, type CategoryCode, type DestinationTypeCode } from "@/lib/domain/types";
import { getSettings } from "./settings";

/** Données du récapitulatif mensuel d'une boulangerie */
export async function monthlyReport(bakeryId: string, month: string) {
  const { from, to } = monthRange(month);
  const [bakery, settings, stops, sales] = await Promise.all([
    prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId } }),
    getSettings(),
    prisma.pickupStop.findMany({
      where: { bakeryId, status: { in: ["COLLECTE", "ABSENT"] }, route: { date: { gte: dayToDate(from), lte: dayToDate(to) } } },
      include: { route: { include: { collector: true } }, collections: { include: { destination: true } } },
      orderBy: { route: { date: "asc" } },
    }),
    prisma.pickupDeclaration.aggregate({
      where: { bakeryId, mode: "VENTE", date: { gte: dayToDate(from), lte: dayToDate(to) } },
      _sum: { totalPriceCents: true },
    }),
  ]);

  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<CategoryCode, number>;
  const byDestination = new Map<string, { name: string; type: DestinationTypeCode | null; kg: number }>();
  let total = 0;
  let co2 = 0;
  const passages = stops.map((s) => {
    const kg = s.collections.reduce((a, c) => a + c.actualWeightKg, 0);
    total += kg;
    // CO2 évité côté boulangerie : on ne retranche pas le transport (mutualisé sur la tournée)
    co2 += co2Avoided(kg, 0, s.route.collector.transportMode, settings);
    for (const c of s.collections) {
      byCategory[c.category] += c.actualWeightKg;
      const key = c.destinationId ?? "none";
      const cur = byDestination.get(key) ?? { name: c.destination?.name ?? "Non encore affecté", type: c.destination?.type ?? null, kg: 0 };
      cur.kg += c.actualWeightKg;
      byDestination.set(key, cur);
    }
    return {
      day: dateToDay(s.route.date),
      status: s.status,
      kg: Math.round(kg * 10) / 10,
      categories: s.collections.map((c) => c.category),
      destinations: [...new Set(s.collections.map((c) => c.destination?.name).filter(Boolean))] as string[],
      temperatureC: s.temperatureC,
      visualCheckOk: s.visualCheckOk,
      collectedAt: s.collectedAt,
    };
  });

  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    bakery,
    month,
    from,
    to,
    totalKg: r1(total),
    collectedCount: passages.filter((p) => p.status === "COLLECTE").length,
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, r1(v)])) as Record<CategoryCode, number>,
    byDestination: [...byDestination.values()].map((d) => ({ ...d, kg: r1(d.kg) })).sort((a, b) => b.kg - a.kg),
    co2Kg: Math.round(co2),
    co2Factor: settings.co2PerKgFood,
    salesCents: sales._sum.totalPriceCents ?? 0,
    passages,
  };
}
export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;
