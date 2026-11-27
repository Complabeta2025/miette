import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { dayToDate, parisDay } from "@/lib/domain/time";
import type { StopUpdateInput } from "@/lib/validation/stop";

export class StopError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function collectorTodayRoute(collectorId: string, day = parisDay()) {
  return prisma.route.findUnique({
    where: { date_collectorId: { date: dayToDate(day), collectorId } },
    include: {
      collector: true,
      stops: {
        orderBy: { order: "asc" },
        include: {
          bakery: true,
          collections: true,
        },
      },
    },
  });
}

export async function stopDetail(stopId: string, collectorId: string) {
  const stop = await prisma.pickupStop.findUnique({
    where: { id: stopId },
    include: { bakery: true, collections: true, route: { include: { stops: { select: { id: true, order: true }, orderBy: { order: "asc" } } } } },
  });
  if (!stop || stop.route.collectorId !== collectorId) return null;
  const declarations = await prisma.pickupDeclaration.findMany({
    where: { bakeryId: stop.bakeryId, date: stop.route.date, nothingToDeclare: false },
    orderBy: { category: "asc" },
  });
  return { stop, declarations };
}

/**
 * Enregistre un enlèvement. Idempotent : un même `clientId` rejoué (synchro hors ligne)
 * ne produit aucun doublon. Une nouvelle saisie (autre clientId) corrige la précédente.
 */
export async function recordStop(params: {
  stopId: string;
  collectorId: string;
  actorId: string;
  input: StopUpdateInput;
  photoUrl: string | null;
}) {
  const { input } = params;
  return prisma.$transaction(async (tx) => {
    const stop = await tx.pickupStop.findUnique({ where: { id: params.stopId }, include: { route: true } });
    if (!stop) throw new StopError("Arrêt introuvable.", 404);
    if (stop.route.collectorId !== params.collectorId) throw new StopError("Cet arrêt n'est pas dans votre tournée.", 403);
    if (stop.clientId === input.clientId) return { stop, duplicate: true };

    const collectedAt = new Date(input.collectedAt);
    const weights = input.status === "COLLECTE" ? input.weights.filter((w) => w.kg > 0) : [];

    // Conserve les destinations déjà affectées par l'admin lors d'une correction
    const previous = await tx.collection.findMany({ where: { stopId: stop.id } });
    await tx.collection.deleteMany({ where: { stopId: stop.id } });
    for (const w of weights) {
      await tx.collection.create({
        data: {
          stopId: stop.id,
          category: w.category,
          actualWeightKg: Math.round(w.kg * 10) / 10,
          destinationId: previous.find((p) => p.category === w.category)?.destinationId ?? null,
        },
      });
    }
    const updated = await tx.pickupStop.update({
      where: { id: stop.id },
      data: {
        status: input.status,
        clientId: input.clientId,
        collectedAt,
        temperatureC: input.temperatureC,
        visualCheckOk: input.visualCheckOk,
        notes: input.notes,
        photoUrl: params.photoUrl ?? stop.photoUrl,
      },
    });

    // Démarrage / clôture automatiques de la tournée
    if (stop.route.status === "PLANIFIEE") {
      await tx.route.update({ where: { id: stop.routeId }, data: { status: "EN_COURS", startedAt: collectedAt } });
    }
    const remaining = await tx.pickupStop.count({ where: { routeId: stop.routeId, status: "A_FAIRE" } });
    if (remaining === 0) {
      await tx.route.update({ where: { id: stop.routeId }, data: { status: "TERMINEE", endedAt: collectedAt } });
    }

    await appendAudit(tx, {
      actorId: params.actorId,
      action: previous.length > 0 || stop.status !== "A_FAIRE" ? "ENLEVEMENT_CORRIGE" : input.status === "COLLECTE" ? "ENLEVEMENT" : "ENLEVEMENT_ABSENT",
      entity: "PickupStop",
      entityId: stop.id,
      payload: {
        day: stop.route.date.toISOString().slice(0, 10),
        bakeryId: stop.bakeryId,
        status: input.status,
        weights: Object.fromEntries(weights.map((w) => [w.category, w.kg])),
        temperatureC: input.temperatureC,
        visualCheckOk: input.visualCheckOk,
        collectedAt: input.collectedAt,
        clientId: input.clientId,
      },
    });
    return { stop: updated, duplicate: false };
  });
}
