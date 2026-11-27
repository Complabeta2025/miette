/**
 * Utilitaires de date/heure en Europe/Paris.
 * Un "jour" métier est une chaîne YYYY-MM-DD dans le fuseau de Paris,
 * stockée en base dans une colonne DATE (minuit UTC du même jour calendaire).
 */
export const TZ = "Europe/Paris";

const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const weekdayFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" });

/** Jour calendaire parisien d'un instant, au format YYYY-MM-DD */
export function parisDay(at: Date = new Date()): string {
  return dayFmt.format(at);
}

/** Heure parisienne "HH:MM" d'un instant */
export function parisTime(at: Date = new Date()): string {
  const s = timeFmt.format(at);
  return s === "24:00" ? "00:00" : s;
}

/** Jour de la semaine parisien (0 = dimanche … 6 = samedi) */
export function parisWeekday(at: Date = new Date()): number {
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[weekdayFmt.format(at)];
}

/** Convertit "YYYY-MM-DD" en Date pour une colonne Prisma @db.Date */
export function dayToDate(day: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Jour invalide : ${day}`);
  return new Date(`${day}T00:00:00.000Z`);
}

/** Convertit une valeur de colonne DATE en "YYYY-MM-DD" */
export function dateToDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Ajoute n jours à un jour "YYYY-MM-DD" */
export function addDays(day: string, n: number): string {
  const d = dayToDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return dateToDay(d);
}

/** Jour de la semaine d'un "YYYY-MM-DD" (0 = dimanche) */
export function weekdayOfDay(day: string): number {
  return dayToDate(day).getUTCDay();
}

/** Lundi de la semaine ISO contenant ce jour */
export function mondayOf(day: string): string {
  const wd = weekdayOfDay(day);
  return addDays(day, wd === 0 ? -6 : 1 - wd);
}

function hmToMinutes(hm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm);
  if (!m) throw new Error(`Heure invalide : ${hm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Vrai si l'instant est strictement avant l'heure limite (HH:MM, heure de Paris) */
export function isBeforeCutoff(cutoff: string, at: Date = new Date()): boolean {
  return hmToMinutes(parisTime(at)) < hmToMinutes(cutoff);
}

/** Minutes restantes avant l'heure limite (négatif si dépassée) */
export function minutesUntil(cutoff: string, at: Date = new Date()): number {
  return hmToMinutes(cutoff) - hmToMinutes(parisTime(at));
}

/** Heure "HH:MM" décalée de n minutes (bornée à la journée) */
export function shiftHm(hm: string, deltaMinutes: number): string {
  const t = Math.min(Math.max(hmToMinutes(hm) + deltaMinutes, 0), 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

const longFmt = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const shortFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });

/** "lundi 3 novembre" */
export function formatDayLong(day: string): string {
  return longFmt.format(dayToDate(day));
}
/** "03/11" */
export function formatDayShort(day: string): string {
  return shortFmt.format(dayToDate(day));
}

/** Date-heure lisible en heure de Paris */
export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}
