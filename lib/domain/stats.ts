import { addDays, mondayOf } from "./time";

export interface DayKg {
  day: string;
  kg: number;
}

/** Totaux par semaine (lundi), sur les `weeks` dernières semaines jusqu'à `today` inclus */
export function weeklyTotals(rows: DayKg[], today: string, weeks: number): { week: string; kg: number }[] {
  const lastMonday = mondayOf(today);
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(lastMonday, -7 * (weeks - 1 - i)), kg: 0 }));
  const index = new Map(out.map((w, i) => [w.week, i]));
  for (const r of rows) {
    const i = index.get(mondayOf(r.day));
    if (i !== undefined) out[i].kg += r.kg;
  }
  return out.map((w) => ({ ...w, kg: Math.round(w.kg * 10) / 10 }));
}

/** Variation en % entre deux valeurs (null si la référence est nulle) */
export function trendPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Taux d'invendus = invendus / production (null si production inconnue) */
export function unsoldRate(unsoldKg: number, productionKg: number | null | undefined): number | null {
  if (!productionKg || productionKg <= 0) return null;
  return Math.round((unsoldKg / productionKg) * 1000) / 10;
}

/** Somme des kg par jour */
export function sumByDay(rows: DayKg[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.day, (m.get(r.day) ?? 0) + r.kg);
  return m;
}
