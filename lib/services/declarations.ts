import "server-only";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { toKg } from "@/lib/domain/conversion";
import { addDays, dayToDate, isBeforeCutoff, parisDay } from "@/lib/domain/time";
import type { CategoryCode, UnitCode } from "@/lib/domain/types";
import type { DeclarationInput } from "@/lib/validation/declaration";
import { getSettings } from "./settings";
import { refreshPlannedRoutes } from "./routes";

export class DeclarationError extends Error {}

/** Raison pour laquelle la déclaration du jour n'est plus modifiable (ou null) */
export async function declarationLock(bakeryId: string, now = new Date()): Promise<string | null> {
  const bakery = await prisma.bakery.findUniqueOrThrow({ where: { id: bakeryId } });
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
      const d = await tx.pickupDeclaration.create({
        data: {
          bakeryId: params.bakeryId,
          date,
          category: item.category,
          estimatedQty: item.qty,
          unit: item.unit,
          estimatedKg,
          photoUrl: keepPhoto,
          createdById: params.userId,
        },
      });
      await appendAudit(tx, {
        actorId: params.userId,
        action: "DECLARATION",
        entity: "PickupDeclaration",
        entityId: d.id,
        payload: { day, bakeryId: params.bakeryId, category: item.category, qty: item.qty, unit: item.unit, estimatedKg },
      });
    }
  });

  await refreshPlannedRoutes(day, params.userId);
}

/** Quantités habituelles par catégorie (moyenne des 4 dernières semaines, unité la plus fréquente) */
export async function usualQuantities(bakeryId: string, today = parisDay()) {
  const rows = await prisma.pickupDeclaration.findMany({
    where: {
      bakeryId,
      nothingToDeclare: false,
      date: { gte: dayToDate(addDays(today, -28)), lt: dayToDate(today) },
    },
    select: { category: true, estimatedQty: true, unit: true },
  });
  const out: Partial<Record<CategoryCode, { qty: number; unit: UnitCode }>> = {};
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
    out[cat] = { unit, qty: unit === "KG" ? Math.max(0.5, Math.round(avg * 2) / 2) : Math.max(1, Math.round(avg)) };
  }
  return out;
}

export async function todayDeclarations(bakeryId: string, day = parisDay()) {
  return prisma.pickupDeclaration.findMany({
    where: { bakeryId, date: dayToDate(day) },
    orderBy: { category: "asc" },
  });
}
