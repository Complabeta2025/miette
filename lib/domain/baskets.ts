import type { BasketStatus } from "@prisma/client";
import { parisDay, parisTime } from "./time";

/** Convertit une date de retrait saisie en heure de Paris en instant. */
export function parisPickupInstant(local: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  for (const offset of ["+01:00", "+02:00"]) {
    const instant = new Date(local + offset);
    if (!Number.isNaN(instant.valueOf()) && `${parisDay(instant)}T${parisTime(instant)}` === local) return instant;
  }
  return null;
}

export function basketStatus(status: BasketStatus, pickupEnd: Date, now = new Date()): string {
  if ((status === "DISPONIBLE" || status === "RESERVE") && pickupEnd <= now) return "Créneau terminé";
  return { DISPONIBLE: "Disponible", RESERVE: "Réservé", RECUPERE: "Récupéré", RETIRE: "Retiré" }[status];
}
