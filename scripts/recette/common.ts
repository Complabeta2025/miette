/**
 * Outils communs des scripts de recette de la PRÉPRODUCTION.
 *
 * Ces scripts n'ajoutent que des données identifiables « RECETTE-… », ne suppriment jamais de table, ne touchent
 * ni à l'administrateur ni aux autres données, et REFUSENT de s'exécuter hors préproduction :
 *   - APP_ENV doit valoir « preproduction » ;
 *   - RECETTE_CONFIRM doit valoir « OUI » (confirmation explicite) ;
 *   - la base ne doit pas contenir les comptes du jeu de démonstration (@miette.test).
 * Ils s'exécutent avec `--conditions react-server` (le paquet « server-only » de l'application l'exige).
 */
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { parisDay, parisTime } from "@/lib/domain/time";

export const RECETTE_PREFIX = "RECETTE-";
export const BAKERY_NAMES = [1, 2, 3, 4, 5].map((n) => `${RECETTE_PREFIX}0${n}`);
export const COLLECTOR_NAME = "RECETTE-CARGO";
export const DESTINATION_NAME = "RECETTE-DEST (fictive)";
export const emailOf = (key: string) => `${key.toLowerCase()}@recette.loopain.invalid`; // domaine réservé : aucun e-mail réel possible

/** Jours de recette distincts, fixes (donc relançables sans doublons) : un jour par scénario de tournée */
export const FIRST_DAY = process.env.RECETTE_FIRST_DAY ?? "2026-11-16";
export const dayN = (n: number) => {
  const d = new Date(`${FIRST_DAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n - 1);
  return d.toISOString().slice(0, 10);
};

export async function assertPreproduction() {
  const problems: string[] = [];
  if (process.env.APP_ENV !== "preproduction") problems.push(`APP_ENV vaut « ${process.env.APP_ENV ?? "(vide)"} » au lieu de « preproduction »`);
  if (process.env.RECETTE_CONFIRM !== "OUI") problems.push("RECETTE_CONFIRM=OUI absent (confirmation explicite requise)");
  if (problems.length === 0) {
    const demo = await prisma.user.count({ where: { email: { endsWith: "@miette.test" } } });
    if (demo > 0) problems.push(`${demo} compte(s) du jeu de démonstration (@miette.test) détecté(s) : ce n'est pas une préproduction vierge`);
    if (dayN(7) > parisDay()) problems.push(`les jours de recette (${dayN(1)} → ${dayN(7)}) ne sont pas tous passés : définissez RECETTE_FIRST_DAY`);
  }
  if (problems.length > 0) {
    console.error("REFUS : ce script ne s'exécute qu'en préproduction.\n - " + problems.join("\n - "));
    process.exit(2);
  }
}

/** Mot de passe de test généré à l'exécution (jamais écrit dans le dépôt) */
export const newPassword = () => randomBytes(12).toString("base64url");

/** Instant « HH:MM à Paris » d'un jour donné, sans toucher à l'horloge de la machine */
export function atParis(day: string, hm: string): Date {
  for (const off of ["+01:00", "+02:00"]) {
    const d = new Date(`${day}T${hm}:00.000${off}`);
    if (parisDay(d) === day && parisTime(d) === hm) return d;
  }
  throw new Error(`Heure introuvable : ${day} ${hm}`);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
