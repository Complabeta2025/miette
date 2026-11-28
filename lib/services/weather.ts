import "server-only";
import { prisma } from "@/lib/db";
import { addDays, dateToDay, dayToDate, parisDay } from "@/lib/domain/time";
import { parseOpenMeteo, parsePlaceKey, placeKey, type DailyWeather } from "@/lib/domain/weather";

export { placeKey };

const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";
const FORECAST = "https://api.open-meteo.com/v1/forecast";

type Fetcher = typeof fetch;

/** `WEATHER_PROVIDER=off` désactive tout appel réseau (le modèle se rabat alors sur les habitudes) */
export const weatherEnabled = () => (process.env.WEATHER_PROVIDER ?? "open-meteo") !== "off";

async function get(url: string, f: Fetcher): Promise<DailyWeather[]> {
  const res = await f(url, { signal: AbortSignal.timeout(6000), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return parseOpenMeteo(await res.json());
}

/** Récupère la météo d'un lieu entre deux jours : archive pour le passé, prévision pour demain et après-demain */
export async function fetchWeather(key: string, from: string, to: string, f: Fetcher = fetch, today = parisDay()): Promise<DailyWeather[]> {
  const { lat, lng } = parsePlaceKey(key);
  const base = `latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Europe%2FParis`;
  const out: DailyWeather[] = [];
  const archiveTo = to < today ? to : addDays(today, -1);
  if (from <= archiveTo) out.push(...(await get(`${ARCHIVE}?${base}&start_date=${from}&end_date=${archiveTo}`, f)));
  if (to >= today) {
    const forecastFrom = from > today ? from : today;
    out.push(...(await get(`${FORECAST}?${base}&start_date=${forecastFrom}&end_date=${to}`, f)));
  }
  return out;
}

/**
 * Complète la base avec la météo manquante (et rafraîchit les prévisions du jour et des jours suivants).
 * Ne lève jamais d'erreur : sans météo, la prévision utilise simplement les habitudes.
 */
export async function ensureWeather(key: string, from: string, to: string, f: Fetcher = fetch): Promise<{ stored: number; ok: boolean }> {
  if (!weatherEnabled()) return { stored: 0, ok: false };
  try {
    const today = parisDay();
    const have = await prisma.weatherDay.findMany({ where: { placeKey: key, date: { gte: dayToDate(from), lte: dayToDate(to) } }, select: { date: true, source: true, fetchedAt: true } });
    const byDay = new Map(have.map((w) => [dateToDay(w.date), w]));
    const fresh = Date.now() - 3 * 60 * 60 * 1000;
    // Passé réel déjà connu : jamais redemandé. Aujourd'hui et le futur : rafraîchis au plus toutes les 3 h.
    // Les jours de démonstration sont remplacés par la vraie météo dès qu'elle est disponible.
    const missing: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const w = byDay.get(d);
      if (!w || w.source !== "open-meteo" || (d >= today && w.fetchedAt.getTime() < fresh)) missing.push(d);
    }
    if (missing.length === 0) return { stored: 0, ok: true };
    const rows = await fetchWeather(key, missing[0], missing[missing.length - 1], f, today);
    const wanted = new Set(missing);
    let stored = 0;
    for (const r of rows) {
      if (!wanted.has(r.day)) continue;
      await prisma.weatherDay.upsert({
        where: { placeKey_date: { placeKey: key, date: dayToDate(r.day) } },
        create: { placeKey: key, date: dayToDate(r.day), tempMaxC: r.tempMaxC, tempMinC: r.tempMinC, precipMm: r.precipMm, source: "open-meteo" },
        update: { tempMaxC: r.tempMaxC, tempMinC: r.tempMinC, precipMm: r.precipMm, source: "open-meteo", fetchedAt: new Date() },
      });
      stored++;
    }
    return { stored, ok: true };
  } catch (e) {
    console.warn("[meteo] indisponible, repli sur les habitudes :", e instanceof Error ? e.message : e);
    return { stored: 0, ok: false };
  }
}
