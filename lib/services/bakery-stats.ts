import "server-only";
import { prisma } from "@/lib/db";
import { addDays, dateToDay, dayToDate, parisDay } from "@/lib/domain/time";
import { trendPct, unsoldRate, weeklyTotals } from "@/lib/domain/stats";

/** Statistiques simples d'une boulangerie sur les dernières semaines */
export async function bakeryHistory(bakeryId: string, weeks = 8, today = parisDay()) {
  const from = addDays(today, -7 * weeks);
  const [bakery, decls, collections] = await Promise.all([
    prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId } }),
    prisma.pickupDeclaration.findMany({
      where: { bakeryId, date: { gte: dayToDate(from), lte: dayToDate(today) } },
      orderBy: { date: "asc" },
    }),
    prisma.collection.findMany({
      where: { stop: { bakeryId, status: "COLLECTE", route: { date: { gte: dayToDate(from), lte: dayToDate(today) } } } },
      include: { stop: { include: { route: { select: { date: true } } } } },
    }),
  ]);
  const declRows = decls.map((d) => ({ day: dateToDay(d.date), kg: d.estimatedKg }));
  const collRows = collections.map((c) => ({ day: dateToDay(c.stop.route.date), kg: c.actualWeightKg }));
  const declaredW = weeklyTotals(declRows, today, weeks);
  const collectedW = weeklyTotals(collRows, today, weeks);

  // Jours ouvrés déclarés par semaine (pour le taux d'invendus)
  const daysPerWeek = weeklyTotals(
    [...new Set(declRows.map((r) => r.day))].map((day) => ({ day, kg: 1 })),
    today,
    weeks,
  );
  const weekly = declaredW.map((w, i) => ({
    week: w.week,
    declared: w.kg,
    collected: collectedW[i].kg,
    rate: unsoldRate(
      collectedW[i].kg || w.kg,
      bakery.avgDailyProductionKg ? bakery.avgDailyProductionKg * daysPerWeek[i].kg : null,
    ),
  }));

  const sumRange = (rows: typeof collRows, a: string, b: string) =>
    Math.round(rows.filter((r) => r.day > a && r.day <= b).reduce((s, r) => s + r.kg, 0) * 10) / 10;
  const last4 = sumRange(collRows, addDays(today, -28), today);
  const prev4 = sumRange(collRows, addDays(today, -56), addDays(today, -28));

  const byDay = new Map<string, { declared: number; collected: number; nothing: boolean }>();
  for (const d of decls) {
    const day = dateToDay(d.date);
    const cur = byDay.get(day) ?? { declared: 0, collected: 0, nothing: false };
    cur.declared += d.estimatedKg;
    cur.nothing ||= d.nothingToDeclare;
    byDay.set(day, cur);
  }
  for (const c of collRows) {
    const cur = byDay.get(c.day) ?? { declared: 0, collected: 0, nothing: false };
    cur.collected += c.kg;
    byDay.set(c.day, cur);
  }
  const recent = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 14)
    .map(([day, v]) => ({ day, ...v }));

  return { bakery, weekly, last4, prev4, trend: trendPct(last4, prev4), recent };
}
