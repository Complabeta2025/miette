import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { dayToDate, parisDay } from "@/lib/domain/time";
import { cashDueCents, type SettlementLine } from "@/lib/domain/pricing";
import { CATEGORY_LABELS } from "@/lib/domain/types";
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
    include: { bakery: true, collections: true, route: { include: { collector: true, stops: { select: { id: true, order: true, trip: true }, orderBy: { order: "asc" } } } } },
  });
  if (!stop || stop.route.collectorId !== collectorId) return null;
  const declarations = await prisma.pickupDeclaration.findMany({
    where: { bakeryId: stop.bakeryId, date: stop.route.date, nothingToDeclare: false },
    orderBy: { category: "asc" },
  });
  const capacityLeft = await capacityLeftKg(prisma, stop, stop.route.collector.capacityKg);
  return { stop, declarations, capacityLeft };
}

const TAKING = ["COLLECTE", "PARTIEL"] as const;
const isTaking = (s: string): s is (typeof TAKING)[number] => (TAKING as readonly string[]).includes(s);

/** Place restante dans le véhicule pour la rotation de cet arrêt (hors poids déjà saisi sur cet arrêt) */
export async function capacityLeftKg(
  db: Pick<typeof prisma, "pickupStop">,
  stop: { id: string; routeId: string; trip: number },
  capacityKg: number,
): Promise<number> {
  const others = await db.pickupStop.findMany({
    where: { routeId: stop.routeId, trip: stop.trip, id: { not: stop.id }, status: { in: [...TAKING] } },
    include: { collections: { select: { actualWeightKg: true } } },
  });
  const carried = others.reduce((s, o) => s + o.collections.reduce((a, c) => a + c.actualWeightKg, 0), 0);
  return Math.round((capacityKg - carried) * 10) / 10;
}

/**
 * Enregistre un enlèvement. Idempotent : un même `clientId` rejoué (synchro hors ligne)
 * ne produit aucun doublon. Une nouvelle saisie (autre clientId) corrige la précédente.
 *
 * Règles vérifiées côté serveur (jamais seulement dans l'interface) :
 *  - le poids total d'une rotation ne dépasse pas la capacité du véhicule ;
 *  - les espèces dues sont calculées sur les quantités acceptées (kg pesés ou pièces prises) ;
 *  - les espèces remises sont obligatoires s'il y a une vente, et tout écart doit être expliqué en note.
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
    const stop = await tx.pickupStop.findUnique({ where: { id: params.stopId }, include: { route: { include: { collector: true } } } });
    if (!stop) throw new StopError("Arrêt introuvable.", 404);
    if (stop.route.collectorId !== params.collectorId) throw new StopError("Cet arrêt n'est pas dans votre tournée.", 403);
    if (stop.clientId === input.clientId) return { stop, duplicate: true };
    if (stop.status === "REPORTE") throw new StopError("Cet arrêt est reporté : l'administration doit le replanifier.", 409);

    const collectedAt = new Date(input.collectedAt);
    const taking = isTaking(input.status);
    const weights = taking ? input.weights.filter((w) => w.kg > 0).map((w) => ({ ...w, kg: Math.round(w.kg * 10) / 10 })) : [];

    // Capacité : le poids pesé ne peut pas dépasser la place restante dans la rotation
    const totalKg = weights.reduce((s, w) => s + w.kg, 0);
    if (taking) {
      const left = await capacityLeftKg(tx, stop, stop.route.collector.capacityKg);
      if (totalKg > left + 1e-9) {
        throw new StopError(
          `Place insuffisante dans le véhicule : ${left.toLocaleString("fr-FR")} kg restants, ${totalKg.toLocaleString("fr-FR")} kg pesés. Prenez moins (collecte partielle) ou retournez au dépôt.`,
          409,
        );
      }
    }

    // Espèces dues sur les quantités acceptées
    const declarations = await tx.pickupDeclaration.findMany({
      where: { bakeryId: stop.bakeryId, date: stop.route.date, nothingToDeclare: false },
    });
    const lines: SettlementLine[] = [];
    for (const d of declarations) {
      if (d.mode !== "VENTE" || !d.category) continue;
      const w = weights.find((x) => x.category === d.category);
      if (d.unit === "PIECES" && taking && w && w.pieces === null) {
        throw new StopError(`Indiquez le nombre de pièces prises pour « ${CATEGORY_LABELS[d.category]} » (vente à la pièce).`, 400);
      }
      lines.push({ mode: "VENTE", unit: d.unit, unitPriceCents: d.unitPriceCents, actualKg: w?.kg ?? 0, piecesTaken: w?.pieces ?? 0 });
    }
    const cashDue = taking ? cashDueCents(lines) : 0;
    let cashReceived: number | null = null;
    if (taking && lines.length > 0) {
      if (input.cashReceivedCents === null) throw new StopError("Indiquez les espèces remises à la boulangerie (0 € si rien).", 400);
      cashReceived = input.cashReceivedCents;
      if (cashReceived !== cashDue && !input.notes) {
        throw new StopError("Les espèces remises diffèrent du montant dû : expliquez l'écart dans la note.", 400);
      }
    }

    // Conserve les destinations déjà affectées par l'admin lors d'une correction
    const previous = await tx.collection.findMany({ where: { stopId: stop.id } });
    await tx.collection.deleteMany({ where: { stopId: stop.id } });
    for (const w of weights) {
      await tx.collection.create({
        data: {
          stopId: stop.id,
          category: w.category,
          actualWeightKg: w.kg,
          piecesTaken: w.pieces,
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
        reason: input.reason,
        notes: input.notes,
        cashDueCents: taking && lines.length > 0 ? cashDue : null,
        cashReceivedCents: cashReceived,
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

    const corrected = previous.length > 0 || stop.status !== "A_FAIRE";
    await appendAudit(tx, {
      actorId: params.actorId,
      action: corrected ? "ENLEVEMENT_CORRIGE" : taking ? "ENLEVEMENT" : "ENLEVEMENT_ABSENT",
      entity: "PickupStop",
      entityId: stop.id,
      payload: {
        day: stop.route.date.toISOString().slice(0, 10),
        bakeryId: stop.bakeryId,
        status: input.status,
        reason: input.reason,
        weights: Object.fromEntries(weights.map((w) => [w.category, w.kg])),
        pieces: Object.fromEntries(weights.filter((w) => w.pieces !== null).map((w) => [w.category, w.pieces])),
        cashDueCents: taking && lines.length > 0 ? cashDue : null,
        cashReceivedCents: cashReceived,
        temperatureC: input.temperatureC,
        visualCheckOk: input.visualCheckOk,
        collectedAt: input.collectedAt,
        clientId: input.clientId,
      },
    });
    return { stop: updated, duplicate: false };
  });
}
