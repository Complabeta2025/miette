"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { basketsEnabled } from "@/lib/features";
import { requireBakery, requirePicker } from "@/lib/session";
import { parisPickupInstant } from "@/lib/domain/baskets";
import { cancelBasketReservation, handOverBasket, publishBasket, reserveBasket, withdrawBasket } from "@/lib/services/baskets";

const basketInput = z.object({
  title: z.string().trim().min(2).max(80),
  contents: z.string().trim().min(2).max(1000),
  quantity: z.string().trim().min(1).max(60),
  price: z.string().trim().regex(/^\d{1,4}([,.]\d{1,2})?$/),
  pickupStart: z.string(),
  pickupEnd: z.string(),
});

function result(ok: boolean, message: string) {
  revalidatePath("/paniers");
  revalidatePath("/boulangerie/paniers");
  revalidatePath("/admin/paniers");
  return { ok, message };
}

export async function publishBasketAction(_prev: unknown, form: FormData) {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const parsed = basketInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Vérifiez le contenu, la quantité et le prix du panier." };
  const { title, contents, quantity, price, pickupStart: start, pickupEnd: end } = parsed.data;
  const pickupStart = parisPickupInstant(start);
  const pickupEnd = parisPickupInstant(end);
  if (!pickupStart || !pickupEnd || pickupStart >= pickupEnd || pickupEnd <= new Date()) {
    return { ok: false, message: "Choisissez un créneau valide qui se termine dans le futur." };
  }
  const ok = await publishBasket(user.bakeryId, user.id, {
    title, contents, quantity, pickupStart, pickupEnd, priceCents: Math.round(Number(price.replace(",", ".")) * 100),
  });
  return result(ok, ok ? "Panier publié." : "La publication est indisponible pour cette boulangerie ou ce créneau.");
}

export async function reserveBasketAction(id: string, _prev: unknown, _form: FormData) {
  const user = await requirePicker();
  const ok = await reserveBasket(id, user.id);
  if (!ok) redirect("/paniers?reservation=indisponible");
  return result(true, "Réservation confirmée.");
}

export async function cancelBasketAction(id: string, code: string, _prev: unknown, _form: FormData) {
  const user = await requirePicker();
  const ok = await cancelBasketReservation(id, user.id, code);
  return result(ok, ok ? "Réservation annulée." : "Cette réservation n’est plus active.");
}

export async function handOverBasketAction(id: string, _prev: unknown, form: FormData) {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const code = String(form.get("code") ?? "").replace(/\s/g, "").toUpperCase();
  const ok = /^[0-9A-F]{10}$/.test(code) && await handOverBasket(id, user.bakeryId, user.id, code);
  return result(ok, ok ? "Remise confirmée." : "Vérifiez le code et le créneau de retrait.");
}

export async function withdrawBasketAction(id: string, _prev: unknown, _form: FormData) {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const ok = await withdrawBasket(id, user.bakeryId, user.id);
  return result(ok, ok ? "Panier retiré." : "Ce panier ne peut plus être retiré.");
}
