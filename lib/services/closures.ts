import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { dayToDate, isBeforeCutoff, parisDay } from "@/lib/domain/time";
import { refreshPlannedRoutes } from "./routes";

export class ClosureError extends Error {}

/** Vrai si la boutique est fermée ce jour-là (fermeture hebdomadaire ou exceptionnelle) */
export async function isClosedOn(bakery: { id: string; closedDays: number[] }, day: string): Promise<boolean> {
  if (bakery.closedDays.includes(dayToDate(day).getUTCDay())) return true;
  return (await prisma.bakeryClosure.count({ where: { bakeryId: bakery.id, date: dayToDate(day) } })) > 0;
}

/** Jours de fermeture exceptionnelle à venir */
export async function upcomingClosures(bakeryId: string, now = new Date()) {
  return prisma.bakeryClosure.findMany({ where: { bakeryId, date: { gte: dayToDate(parisDay(now)) } }, orderBy: { date: "asc" } });
}

/**
 * Déclare une fermeture exceptionnelle. Pour aujourd'hui : seulement avant l'heure limite et si la tournée
 * n'a pas démarré ; la déclaration du jour est alors retirée (pas de passage inutile du collecteur).
 */
export async function addClosure(params: { bakeryId: string; day: string; reason: string | null; userId: string; now?: Date }) {
  const now = params.now ?? new Date();
  const today = parisDay(now);
  if (params.day < today) throw new ClosureError("Cette date est passée.");
  const bakery = await prisma.bakery.findUniqueOrThrow({ where: { id: params.bakeryId } });
  const date = dayToDate(params.day);
  if (params.day === today) {
    if (!isBeforeCutoff(bakery.declarationCutoff, now)) {
      throw new ClosureError(`L'heure limite (${bakery.declarationCutoff}) est passée : utilisez « Demander une correction ».`);
    }
    const started = await prisma.pickupStop.findFirst({ where: { bakeryId: bakery.id, route: { date, status: { not: "PLANIFIEE" } } } });
    if (started) throw new ClosureError("La tournée a déjà démarré : contactez l'administration.");
  }
  await prisma.$transaction(async (tx) => {
    const c = await tx.bakeryClosure.upsert({
      where: { bakeryId_date: { bakeryId: bakery.id, date } },
      create: { bakeryId: bakery.id, date, reason: params.reason, createdById: params.userId },
      update: { reason: params.reason },
    });
    const removed = await tx.pickupDeclaration.deleteMany({ where: { bakeryId: bakery.id, date } });
    await appendAudit(tx, {
      actorId: params.userId,
      action: "FERMETURE_EXCEPTIONNELLE",
      entity: "BakeryClosure",
      entityId: c.id,
      payload: { day: params.day, bakeryId: bakery.id, reason: params.reason, declarationsRemoved: removed.count },
    });
  });
  if (params.day === today) await refreshPlannedRoutes(today, params.userId);
}

export async function removeClosure(params: { bakeryId: string; closureId: string; userId: string }) {
  const c = await prisma.bakeryClosure.findUnique({ where: { id: params.closureId } });
  if (!c || c.bakeryId !== params.bakeryId) throw new ClosureError("Fermeture introuvable.");
  await prisma.$transaction(async (tx) => {
    await tx.bakeryClosure.delete({ where: { id: c.id } });
    await appendAudit(tx, { actorId: params.userId, action: "FERMETURE_ANNULEE", entity: "BakeryClosure", entityId: c.id, payload: { day: c.date.toISOString().slice(0, 10), bakeryId: c.bakeryId } });
  });
}
