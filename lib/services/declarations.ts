import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { toKg } from "@/lib/domain/conversion";
import { addDays, dayToDate, isBeforeCutoff, parisDay } from "@/lib/domain/time";
import type { CategoryCode, UnitCode } from "@/lib/domain/types";
import { lineTotalCents } from "@/lib/domain/pricing";
import type { DeclarationInput } from "@/lib/validation/declaration";
import { getSettings } from "./settings";
import { refreshPlannedRoutes } from "./routes";

export class DeclarationError extends Error {}

/** Raison pour laquelle la déclaration du jour n'est plus modifiable (ou null) */
export async function declarationLock(bakeryId: string, now = new Date()): Promise<string | null> {
  const bakery = await prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId } });
  const closure = await prisma.bakeryClosure.findUnique({ where: { bakeryId_date: { bakeryId, date: dayToDate(parisDay(now)) } } });
  if (closure) return "Vous avez indiqué une fermeture exceptionnelle aujourd'hui.";
  if (!isBeforeCutoff(bakery.declarationCutoff, now)) {
    return `L'heure limite de déclaration (${bakery.declarationCutoff}) est passée.`;
  }
  const stop = await prisma.pickupStop.findFirst({
    where: { bakeryId, route: { date: dayToDate(parisDay(now)), status: { not: "PLANIFIEE" } } },
  });
  if (stop) return "La tournée a déjà démarré.";
  return null;
}

/** Enregistre (ou remplace) la déclaration du jour d'une boulangerie */
export async function saveDeclaration(params: {
  bakeryId: string;
  userId: string;
  input: DeclarationInput;
  photoUrl: string | null;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const lock = await declarationLock(params.bakeryId, now);
  if (lock) throw new DeclarationError(lock);

  const day = parisDay(now);
  const date = dayToDate(day);
  const settings = await getSettings();

  await prisma.$transaction(async (tx) => {
    const previous = await tx.pickupDeclaration.findMany({ where: { bakeryId: params.bakeryId, date } });
    const keepPhoto = params.photoUrl ?? previous.find((p) => p.photoUrl)?.photoUrl ?? null;
    await tx.pickupDeclaration.deleteMany({ where: { bakeryId: params.bakeryId, date } });

    if (params.input.nothing) {
      const d = await tx.pickupDeclaration.create({
        data: { bakeryId: params.bakeryId, date, nothingToDeclare: true, createdById: params.userId },
      });
      await appendAudit(tx, {
        actorId: params.userId,
        action: "DECLARATION_RIEN",
        entity: "PickupDeclaration",
        entityId: d.id,
        payload: { day, bakeryId: params.bakeryId, replaced: previous.length },
      });
      return;
    }
    for (const item of params.input.items) {
      const estimatedKg = toKg(item.qty, item.unit, item.category, settings.pieceToKg);
      const totalPriceCents = item.mode === "VENTE" && item.unitPriceCents ? lineTotalCents(item.qty, item.unitPriceCents) : null;
      const d = await tx.pickupDeclaration.create({
        data: {
          bakeryId: params.bakeryId,
          date,
          category: item.category,
          estimatedQty: item.qty,
          unit: item.unit,
          estimatedKg,
          mode: item.mode,
          unitPriceCents: item.mode === "VENTE" ? item.unitPriceCents : null,
          totalPriceCents,
          photoUrl: keepPhoto,
          createdById: params.userId,
        },
      });
      await appendAudit(tx, {
        actorId: params.userId,
        action: "DECLARATION",
        entity: "PickupDeclaration",
        entityId: d.id,
        payload: { day, bakeryId: params.bakeryId, category: item.category, qty: item.qty, unit: item.unit, estimatedKg, mode: item.mode, unitPriceCents: item.unitPriceCents, totalPriceCents },
      });
    }
  });

  await refreshPlannedRoutes(day, params.userId);
}

export interface UsualItem {
  qty: number;
  unit: UnitCode;
  mode: "DON" | "VENTE";
  unitPriceCents: number | null;
}

/** Quantités habituelles par catégorie (moyenne des 4 dernières semaines, unité la plus fréquente),
 *  avec le dernier mode (don / vente) et le dernier prix pratiqués */
export async function usualQuantities(bakeryId: string, today = parisDay()) {
  const rows = await prisma.pickupDeclaration.findMany({
    where: {
      bakeryId,
      nothingToDeclare: false,
      date: { gte: dayToDate(addDays(today, -28)), lt: dayToDate(today) },
    },
    select: { category: true, estimatedQty: true, unit: true, mode: true, unitPriceCents: true, date: true },
    orderBy: { date: "asc" },
  });
  const out: Partial<Record<CategoryCode, UsualItem>> = {};
  const groups = new Map<CategoryCode, typeof rows>();
  for (const r of rows) {
    if (!r.category) continue;
    groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
  }
  for (const [cat, list] of groups) {
    const kg = list.filter((r) => r.unit === "KG");
    const unit: UnitCode = kg.length >= list.length / 2 ? "KG" : "PIECES";
    const same = list.filter((r) => r.unit === unit);
    const avg = same.reduce((s, r) => s + r.estimatedQty, 0) / same.length;
    const last = list[list.length - 1];
    const lastPrice = [...list].reverse().find((r) => r.unitPriceCents)?.unitPriceCents ?? null;
    out[cat] = {
      unit,
      qty: unit === "KG" ? Math.max(0.5, Math.round(avg * 2) / 2) : Math.max(1, Math.round(avg)),
      mode: last.mode,
      unitPriceCents: lastPrice,
    };
  }
  return out;
}

export async function todayDeclarations(bakeryId: string, day = parisDay()) {
  return prisma.pickupDeclaration.findMany({
    where: { bakeryId, date: dayToDate(day) },
    orderBy: { category: "asc" },
  });
}

/**
 * Correction validée par l'admin après l'heure limite. Autorisée tant que l'arrêt n'est pas traité ;
 * met à jour la charge de l'arrêt, invalide le plan s'il était validé, et refuse une rotation surchargée
 * pour une tournée démarrée. Tout est tracé dans le journal.
 */
export async function applyCorrection(params: { issueId: string; adminId: string; quantities: Partial<Record<CategoryCode, number>> }) {
  const settings = await getSettings();
  return prisma.$transaction(async (tx) => {
    const issue = await tx.issue.findUniqueOrThrow({ where: { id: params.issueId } });
    if (issue.type !== "CORRECTION_DECLARATION") throw new DeclarationError("Ce signalement n'est pas une demande de correction.");
    if (issue.status !== "OUVERT") throw new DeclarationError("Demande déjà traitée.");
    const decls = await tx.pickupDeclaration.findMany({ where: { bakeryId: issue.bakeryId, date: issue.date, nothingToDeclare: false } });
    if (decls.length === 0) throw new DeclarationError("Aucune déclaration à corriger ce jour-là.");
    const stop = await tx.pickupStop.findFirst({ where: { bakeryId: issue.bakeryId, route: { date: issue.date } }, include: { route: { include: { collector: true } } } });
    if (stop && stop.status !== "A_FAIRE") throw new DeclarationError("L'arrêt est déjà traité : corrigez la pesée plutôt que la déclaration.");

    const changes: Record<string, { from: number; to: number }> = {};
    let newKg = 0;
    for (const d of decls) {
      const q = params.quantities[d.category as CategoryCode];
      const qty = q === undefined ? d.estimatedQty : q;
      if (!Number.isFinite(qty) || qty < 0 || qty > 500 || (d.unit === "PIECES" && !Number.isInteger(qty))) {
        throw new DeclarationError("Quantité invalide (pièces en nombre entier).");
      }
      const estimatedKg = toKg(qty, d.unit, d.category!, settings.pieceToKg);
      newKg += estimatedKg;
      if (qty !== d.estimatedQty) changes[d.category!] = { from: d.estimatedQty, to: qty };
      await tx.pickupDeclaration.update({
        where: { id: d.id },
        data: { estimatedQty: qty, estimatedKg, totalPriceCents: d.mode === "VENTE" && d.unitPriceCents ? lineTotalCents(qty, d.unitPriceCents) : null },
      });
    }
    newKg = Math.round(newKg * 10) / 10;
    if (stop) {
      const tripKg = (await tx.pickupStop.findMany({ where: { routeId: stop.routeId, trip: stop.trip, id: { not: stop.id }, status: { notIn: ["ANNULE", "REPORTE"] } } }))
        .reduce((a, x) => a + x.estimatedKg, 0) + newKg;
      if (stop.route.status !== "PLANIFIEE" && tripKg > stop.route.collector.capacityKg) {
        throw new DeclarationError(`La rotation dépasserait ${stop.route.collector.capacityKg} kg : correction refusée, prévoyez un passage séparé.`);
      }
      await tx.pickupStop.update({
        where: { id: stop.id },
        data: { estimatedKg: newKg, notes: [stop.notes, "Déclaration corrigée après l'heure limite (validée par l'administration)."].filter(Boolean).join("\n") },
      });
      await tx.route.update({ where: { id: stop.routeId }, data: { validatedAt: null, estimatedKg: { increment: newKg - stop.estimatedKg } } });
    }
    await tx.issue.update({ where: { id: issue.id }, data: { status: "RESOLU" } });
    await appendAudit(tx, {
      actorId: params.adminId,
      action: "DECLARATION_CORRIGEE_ADMIN",
      entity: "PickupDeclaration",
      entityId: issue.id,
      payload: { day: issue.date.toISOString().slice(0, 10), bakeryId: issue.bakeryId, changes, stopId: stop?.id ?? null, newKg },
    });
    return { changes, newKg };
  });
}
