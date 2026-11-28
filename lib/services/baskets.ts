import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { newPickupCode } from "@/lib/domain/basket-code";

const SUMMARY = { id: true, title: true, contents: true, quantity: true, priceCents: true, pickupStart: true, pickupEnd: true, status: true } as const;
export type BasketSummary = Prisma.BasketGetPayload<{ select: typeof SUMMARY }>;

export interface BasketInput {
  title: string;
  contents: string;
  quantity: string;
  priceCents: number;
  pickupStart: Date;
  pickupEnd: Date;
}

/** Publie un panier ; renvoie le panier créé (pour l'afficher aussitôt) ou null s'il ne peut pas être publié */
export async function publishBasket(bakeryId: string, actorId: string, data: BasketInput): Promise<BasketSummary | null> {
  return prisma.$transaction(async (tx) => {
    const bakery = await tx.bakery.findFirst({ where: { id: bakeryId, active: true, pendingApproval: false }, select: { id: true } });
    if (!bakery || data.pickupEnd <= new Date() || data.pickupStart >= data.pickupEnd) return null;
    const basket = await tx.basket.create({ data: { ...data, bakeryId }, select: SUMMARY });
    await appendAudit(tx, { actorId, action: "PANIER_PUBLIE", entity: "Basket", entityId: basket.id });
    return basket;
  });
}

/** PostgreSQL réévalue le filtre après un verrou concurrent sur la ligne. */
async function changeBasket(
  id: string,
  actorId: string,
  action: string,
  where: Prisma.BasketWhereInput,
  data: Prisma.BasketUncheckedUpdateManyInput,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.basket.updateMany({ where: { ...where, id }, data });
    if (!updated.count) return false;
    await appendAudit(tx, { actorId, action, entity: "Basket", entityId: id });
    return true;
  });
}

export async function reserveBasket(id: string, pickerId: string): Promise<boolean> {
  const now = new Date();
  const reserved = await changeBasket(id, pickerId, "PANIER_RESERVE", {
    status: "DISPONIBLE", deletedAt: null, pickupEnd: { gt: now }, bakery: { active: true, pendingApproval: false },
  }, {
    status: "RESERVE", pickerId, pickupCode: newPickupCode(),
  });
  if (reserved) return true;
  const existing = await prisma.basket.findFirst({
    where: { id, pickerId, status: "RESERVE", deletedAt: null, pickupEnd: { gt: now } }, select: { id: true },
  });
  return Boolean(existing);
}

export function cancelBasketReservation(id: string, pickerId: string, code: string): Promise<boolean> {
  return changeBasket(id, pickerId, "PANIER_RESERVATION_ANNULEE", {
    status: "RESERVE", pickerId, pickupCode: code, pickupEnd: { gt: new Date() },
  }, { status: "DISPONIBLE", pickerId: null, pickupCode: null });
}

export function handOverBasket(id: string, bakeryId: string, actorId: string, code: string): Promise<boolean> {
  const now = new Date();
  return changeBasket(id, actorId, "PANIER_REMIS", {
    bakeryId, status: "RESERVE", deletedAt: null, pickupCode: code, pickupStart: { lte: now }, pickupEnd: { gt: now },
  }, { status: "RECUPERE", pickupCode: null });
}

/**
 * Retire un panier : il n'est plus proposé aux clients mais reste visible chez la boulangerie (« Retiré »).
 * Un panier déjà réservé n'est retiré qu'avec une confirmation explicite (`confirmReserved`) : la réservation est alors annulée.
 */
export function withdrawBasket(id: string, bakeryId: string, actorId: string, confirmReserved = false): Promise<boolean> {
  return changeBasket(id, actorId, confirmReserved ? "PANIER_RETIRE_RESERVE" : "PANIER_RETIRE", {
    bakeryId, deletedAt: null, status: confirmReserved ? { in: ["DISPONIBLE", "RESERVE"] } : "DISPONIBLE", pickupEnd: { gt: new Date() },
  }, { status: "RETIRE", pickupCode: null });
}

/** Modifie un panier disponible et non réservé (même panier, même identifiant) */
export function updateBasket(id: string, bakeryId: string, actorId: string, data: BasketInput): Promise<boolean> {
  const now = new Date();
  if (data.pickupEnd <= now || data.pickupStart >= data.pickupEnd) return Promise.resolve(false);
  return changeBasket(id, actorId, "PANIER_MODIFIE", { bakeryId, status: "DISPONIBLE", deletedAt: null, pickupEnd: { gt: now } }, data);
}

/**
 * Supprime un panier de la liste de la boulangerie : possible pour un panier disponible non réservé ou déjà retiré.
 * Rien n'est effacé : la ligne et l'audit restent côté serveur (`deletedAt`), et le panier cesse d'être proposé.
 */
export function deleteBasket(id: string, bakeryId: string, actorId: string): Promise<boolean> {
  return changeBasket(id, actorId, "PANIER_SUPPRIME", { bakeryId, deletedAt: null, status: { in: ["DISPONIBLE", "RETIRE"] } }, { status: "RETIRE", pickupCode: null, deletedAt: new Date() });
}

/** Pourquoi une action sur un panier a été refusée (état réel au moment du refus, pour un message clair) */
export async function basketBlockReason(id: string, bakeryId: string): Promise<"inconnu" | "supprime" | "reserve" | "recupere" | "retire" | "termine" | "disponible"> {
  const b = await prisma.basket.findFirst({ where: { id, bakeryId }, select: { status: true, deletedAt: true, pickupEnd: true } });
  if (!b) return "inconnu";
  if (b.deletedAt) return "supprime";
  if (b.status === "RESERVE") return "reserve";
  if (b.status === "RECUPERE") return "recupere";
  if (b.status === "RETIRE") return "retire";
  return b.pickupEnd <= new Date() ? "termine" : "disponible";
}
