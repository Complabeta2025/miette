import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";

export async function publishBasket(bakeryId: string, actorId: string, data: {
  title: string;
  contents: string;
  quantity: string;
  priceCents: number;
  pickupStart: Date;
  pickupEnd: Date;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const bakery = await tx.bakery.findFirst({ where: { id: bakeryId, active: true, pendingApproval: false }, select: { id: true } });
    if (!bakery || data.pickupEnd <= new Date() || data.pickupStart >= data.pickupEnd) return false;
    const basket = await tx.basket.create({ data: { ...data, bakeryId } });
    await appendAudit(tx, { actorId, action: "PANIER_PUBLIE", entity: "Basket", entityId: basket.id });
    return true;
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
    status: "DISPONIBLE", pickupEnd: { gt: now }, bakery: { active: true, pendingApproval: false },
  }, {
    status: "RESERVE", pickerId, pickupCode: randomBytes(5).toString("hex").toUpperCase(),
  });
  if (reserved) return true;
  const existing = await prisma.basket.findFirst({
    where: { id, pickerId, status: "RESERVE", pickupEnd: { gt: now } }, select: { id: true },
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
    bakeryId, status: "RESERVE", pickupCode: code, pickupStart: { lte: now }, pickupEnd: { gt: now },
  }, { status: "RECUPERE", pickupCode: null });
}

export function withdrawBasket(id: string, bakeryId: string, actorId: string): Promise<boolean> {
  return changeBasket(id, actorId, "PANIER_RETIRE", {
    bakeryId, status: { in: ["DISPONIBLE", "RESERVE"] }, pickupEnd: { gt: new Date() },
  }, { status: "RETIRE", pickupCode: null });
}
