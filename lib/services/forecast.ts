import "server-only";
import { prisma } from "@/lib/db";
import { addDays, dateToDay, dayToDate, parisDay, weekdayOfDay } from "@/lib/domain/time";
import { allocateHalfKg, forecast, MIN_DAYS, roundHalf, suggestCut, TARGET_MAE_KG, type ForecastResult, type Obs } from "@/lib/domain/forecast";
import type { CategoryCode } from "@/lib/domain/types";
import { ensureWeather, placeKey } from "./weather";

const HISTORY_DAYS = 200;

/**
 * Invendus réellement constatés, jour par jour : poids pesés par le collecteur quand ils existent,
 * sinon estimation déclarée. Un jour « rien à déclarer » compte pour 0 kg ; un jour sans
 * déclaration (fermeture, oubli) est ignoré.
 */
export async function bakeryObservations(bakeryId: string, upTo: string): Promise<{ obs: Obs[]; byCategory: Record<string, number> }> {
  const from = addDays(upTo, -HISTORY_DAYS);
  const [decls, stops, bakery] = await Promise.all([
    prisma.pickupDeclaration.findMany({
      where: { bakeryId, date: { gte: dayToDate(from), lt: dayToDate(upTo) } },
      select: { date: true, estimatedKg: true, category: true, nothingToDeclare: true },
    }),
    prisma.pickupStop.findMany({
      where: { bakeryId, route: { date: { gte: dayToDate(from), lt: dayToDate(upTo) } } },
      select: { status: true, route: { select: { date: true } }, collections: { select: { actualWeightKg: true, category: true } } },
    }),
    prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId }, select: { lat: true, lng: true } }),
  ]);
  const key = placeKey(bakery.lat, bakery.lng);
  const weather = await prisma.weatherDay.findMany({ where: { placeKey: key, date: { gte: dayToDate(from), lt: dayToDate(upTo) } } });
  const wx = new Map(weather.map((w) => [dateToDay(w.date), w]));

  const declared = new Map<string, number>();
  for (const d of decls) {
    const day = dateToDay(d.date);
    declared.set(day, (declared.get(day) ?? 0) + (d.nothingToDeclare ? 0 : d.estimatedKg));
  }
  const weighed = new Map<string, number>();
  const byCategory: Record<string, number> = {};
  const recentFrom = addDays(upTo, -28);
  for (const s of stops) {
    const day = dateToDay(s.route.date);
    if (s.status === "COLLECTE") {
      const kg = s.collections.reduce((t, c) => t + c.actualWeightKg, 0);
      weighed.set(day, kg);
      if (day >= recentFrom) for (const c of s.collections) byCategory[c.category] = (byCategory[c.category] ?? 0) + c.actualWeightKg;
    } else if (s.status === "ABSENT") weighed.set(day, 0);
  }
  const obs: Obs[] = [...declared.keys()]
    .sort()
    .map((day) => {
      const w = wx.get(day);
      return { day, kg: Math.round((weighed.get(day) ?? declared.get(day) ?? 0) * 100) / 100, tempMaxC: w?.tempMaxC ?? null, precipMm: w?.precipMm ?? null };
    });
  return { obs, byCategory };
}

/** Prochain jour d'ouverture de la boulangerie à partir de `from` (inclus) */
export function nextOpenDay(closedDays: number[], from: string): string {
  let d = from;
  for (let i = 0; i < 7 && closedDays.includes(weekdayOfDay(d)); i++) d = addDays(d, 1);
  return d;
}

export interface BakeryForecast {
  result: ForecastResult;
  targetDay: string;
  isTomorrow: boolean;
  /** Prévision répartie par catégorie, par pas de 0,5 kg */
  byCategory: Partial<Record<CategoryCode, number>>;
  /** Réduction de production prudente suggérée, en kg (0 = rien à changer) */
  cutKg: number;
  /** Production moyenne connue et production conseillée, si la boulangerie l'a renseignée */
  production: { usualKg: number; adviceKg: number } | null;
  weatherAvailable: boolean;
  targetWeather: { tempMaxC: number; precipMm: number } | null;
}

/** Prévision des invendus du prochain jour d'ouverture ; enregistre la prévision pour mesurer sa précision */
export async function bakeryForecast(bakeryId: string, today = parisDay()): Promise<BakeryForecast> {
  const bakery = await prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId }, select: { lat: true, lng: true, closedDays: true, avgDailyProductionKg: true } });
  const targetDay = nextOpenDay(bakery.closedDays, addDays(today, 1));
  const key = placeKey(bakery.lat, bakery.lng);

  await ensureWeather(key, addDays(today, -HISTORY_DAYS), targetDay <= addDays(today, 14) ? targetDay : addDays(today, 14));
  const { obs, byCategory } = await bakeryObservations(bakeryId, targetDay);
  const w = await prisma.weatherDay.findUnique({ where: { placeKey_date: { placeKey: key, date: dayToDate(targetDay) } } });
  const targetWeather = w ? { tempMaxC: w.tempMaxC, precipMm: w.precipMm } : null;
  const result = forecast(obs, { day: targetDay, tempMaxC: targetWeather?.tempMaxC ?? null, precipMm: targetWeather?.precipMm ?? null });

  const weatherAvailable = obs.some((o) => o.tempMaxC != null);
  let cat: Partial<Record<CategoryCode, number>> = {};
  let cutKg = 0;
  let production: BakeryForecast["production"] = null;
  if (result.kgRounded !== null) {
    cat = allocateHalfKg(result.kgRounded, byCategory as Partial<Record<CategoryCode, number>>);
    cutKg = suggestCut(result.kgRounded);
    if (bakery.avgDailyProductionKg) {
      production = { usualKg: bakery.avgDailyProductionKg, adviceKg: roundHalf(Math.max(0, bakery.avgDailyProductionKg - cutKg)) };
    }
    await prisma.forecast.upsert({
      where: { bakeryId_date: { bakeryId, date: dayToDate(targetDay) } },
      create: { bakeryId, date: dayToDate(targetDay), predictedKg: result.kgRounded, maeKg: result.maeKg, model: result.model ?? "semaine" },
      update: { predictedKg: result.kgRounded, maeKg: result.maeKg, model: result.model ?? "semaine" },
    });
  }
  return { result, targetDay, isTomorrow: targetDay === addDays(today, 1), byCategory: cat, cutKg, production, weatherAvailable, targetWeather };
}

export interface AccuracyRow {
  bakeryId: string;
  name: string;
  historyDays: number;
  status: ForecastResult["status"];
  model: ForecastResult["model"];
  backtestMae: number | null;
  naiveMae: number | null;
  gainPct: number | null;
  /** Précision réellement mesurée sur les prévisions déjà publiées */
  publishedN: number;
  publishedMae: number | null;
  withinTarget: number;
}

/** Tableau de suivi de la précision par boulangerie (rétro-test + prévisions réellement publiées) */
export async function forecastAccuracy(today = parisDay()): Promise<AccuracyRow[]> {
  const bakeries = await prisma.bakery.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const rows: AccuracyRow[] = [];
  for (const b of bakeries) {
    const { obs } = await bakeryObservations(b.id, today);
    const f = forecast(obs, { day: today });
    const logged = await prisma.forecast.findMany({ where: { bakeryId: b.id, date: { lt: dayToDate(today) } } });
    const actual = new Map(obs.map((o) => [o.day, o.kg]));
    const errs = logged.map((l) => ({ e: Math.abs(l.predictedKg - (actual.get(dateToDay(l.date)) ?? NaN)) })).filter((x) => Number.isFinite(x.e));
    rows.push({
      bakeryId: b.id,
      name: b.name,
      historyDays: obs.length,
      status: obs.length < MIN_DAYS ? "insuffisant" : f.status,
      model: f.model,
      backtestMae: f.maeKg,
      naiveMae: f.naiveMaeKg,
      gainPct: f.gainPct,
      publishedN: errs.length,
      publishedMae: errs.length ? errs.reduce((s, x) => s + x.e, 0) / errs.length : null,
      withinTarget: errs.filter((x) => x.e <= TARGET_MAE_KG).length,
    });
  }
  return rows;
}
