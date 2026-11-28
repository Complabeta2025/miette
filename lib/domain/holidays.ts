/**
 * Jours fériés français (métropole), calculés hors ligne.
 * Les jours fériés et leurs veilles changent nettement la fréquentation d'une boulangerie.
 */
import { addDays, weekdayOfDay } from "./time";

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher), au format YYYY-MM-DD */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const cache = new Map<number, Map<string, string>>();

/** Les 11 jours fériés de l'année : date → nom */
export function frenchHolidays(year: number): Map<string, string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const easter = easterSunday(year);
  const y = String(year);
  const list: [string, string][] = [
    [`${y}-01-01`, "Jour de l’an"],
    [addDays(easter, 1), "Lundi de Pâques"],
    [`${y}-05-01`, "Fête du travail"],
    [`${y}-05-08`, "Victoire 1945"],
    [addDays(easter, 39), "Ascension"],
    [addDays(easter, 50), "Lundi de Pentecôte"],
    [`${y}-07-14`, "Fête nationale"],
    [`${y}-08-15`, "Assomption"],
    [`${y}-11-01`, "Toussaint"],
    [`${y}-11-11`, "Armistice"],
    [`${y}-12-25`, "Noël"],
  ];
  const m = new Map(list);
  cache.set(year, m);
  return m;
}

export function holidayName(day: string): string | null {
  return frenchHolidays(Number(day.slice(0, 4))).get(day) ?? null;
}

export const isHoliday = (day: string) => holidayName(day) !== null;

/** Veille d'un jour férié (hors dimanche) : forte affluence en boulangerie */
export function isHolidayEve(day: string): boolean {
  return isHoliday(addDays(day, 1)) && weekdayOfDay(day) !== 0;
}

/** Pont : jour entre un férié (mardi ou jeudi) et le week-end */
export function isBridgeDay(day: string): boolean {
  const wd = weekdayOfDay(day);
  return (wd === 5 && isHoliday(addDays(day, -1))) || (wd === 1 && isHoliday(addDays(day, 1)));
}
