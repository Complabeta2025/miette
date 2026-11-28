"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { basketsEnabled } from "@/lib/features";
import { requireBakery, requirePicker } from "@/lib/session";
import { parisPickupInstant } from "@/lib/domain/baskets";
import { prisma } from "@/lib/db";
import { isPickupCodeFormat, normalizePickupCode } from "@/lib/domain/basket-code";
import { consume, isLimited, LIMITS } from "@/lib/rate-limit";
import {
  basketBlockReason, cancelBasketReservation, deleteBasket, handOverBasket, publishBasket, reserveBasket, updateBasket, withdrawBasket,
  type BasketInput, type BasketSummary,
} from "@/lib/services/baskets";

const basketInput = z.object({
  title: z.string().trim().min(2).max(80),
  contents: z.string().trim().min(2).max(1000),
  quantity: z.string().trim().min(1).max(60),
  price: z.string().trim().regex(/^\d{1,4}([,.]\d{1,2})?$/),
  pickupStart: z.string(),
  pickupEnd: z.string(),
});

export interface SerializedBasket {
  id: string;
  title: string;
  contents: string;
  quantity: string;
  priceCents: number;
  pickupStart: string;
  pickupEnd: string;
  status: "DISPONIBLE" | "RESERVE" | "RECUPERE" | "RETIRE";
}
export type BasketResult = { ok: boolean; message: string; basket?: SerializedBasket };

function result(ok: boolean, message: string, basket?: SerializedBasket): BasketResult {
  // Un refus ne rafraîchit pas la page : le message reste affiché à côté du bouton (la liste se met à jour toutes les 10 s)
  if (ok) {
    revalidatePath("/paniers");
    revalidatePath("/boulangerie/paniers");
    revalidatePath("/admin/paniers");
  }
  return { ok, message, basket };
}

/** Formulaire de publication ou de modification → champs validés, ou message d'erreur */
function parseBasketForm(form: FormData): { data: BasketInput } | { error: string } {
  const parsed = basketInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Vérifiez le contenu, la quantité et le prix du panier." };
  const { title, contents, quantity, price, pickupStart: start, pickupEnd: end } = parsed.data;
  const pickupStart = parisPickupInstant(start);
  const pickupEnd = parisPickupInstant(end);
  if (!pickupStart || !pickupEnd || pickupStart >= pickupEnd || pickupEnd <= new Date()) {
    return { error: "Choisissez un créneau valide qui se termine dans le futur." };
  }
  return { data: { title, contents, quantity, pickupStart, pickupEnd, priceCents: Math.round(Number(price.replace(",", ".")) * 100) } };
}

const serialize = (b: BasketSummary): SerializedBasket => ({ ...b, pickupStart: b.pickupStart.toISOString(), pickupEnd: b.pickupEnd.toISOString() });

/** Message clair quand une action devient incompatible avec l'état réel du panier (ex. réservé au même moment) */
async function conflict(id: string, bakeryId: string, verb: "modifié" | "supprimé" | "retiré"): Promise<string> {
  switch (await basketBlockReason(id, bakeryId)) {
    case "reserve":
      return verb === "retiré"
        ? "Ce panier est réservé : confirmez pour le retirer (la réservation sera annulée)."
        : `Ce panier vient d’être réservé : il ne peut plus être ${verb}. Vous pouvez le retirer, ou confirmer sa remise avec le code du client.`;
    case "recupere":
      return `Ce panier a déjà été récupéré : il reste dans l’historique et ne peut plus être ${verb}.`;
    case "supprime":
      return "Ce panier a déjà été supprimé.";
    case "retire":
      return verb === "retiré" ? "Ce panier est déjà retiré." : `Ce panier est retiré : il ne peut plus être ${verb}.`;
    case "termine":
      return `Le créneau de ce panier est terminé : il ne peut plus être ${verb}.`;
    default:
      return `Ce panier ne peut plus être ${verb}.`;
  }
}

export async function publishBasketAction(_prev: unknown, form: FormData): Promise<BasketResult> {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const parsed = parseBasketForm(form);
  if ("error" in parsed) return { ok: false, message: parsed.error };
  const basket = await publishBasket(user.bakeryId, user.id, parsed.data);
  return basket ? result(true, "Panier publié.", serialize(basket)) : result(false, "La publication est indisponible pour cette boulangerie ou ce créneau.");
}

/** Modifie le panier existant (même identifiant) tant qu'il est disponible et non réservé */
export async function updateBasketAction(id: string, _prev: unknown, form: FormData): Promise<BasketResult> {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const parsed = parseBasketForm(form);
  if ("error" in parsed) return { ok: false, message: parsed.error };
  if (!(await updateBasket(id, user.bakeryId, user.id, parsed.data))) return result(false, await conflict(id, user.bakeryId, "modifié"));
  const saved = await prisma.basket.findFirstOrThrow({ where: { id, bakeryId: user.bakeryId }, select: { id: true, title: true, contents: true, quantity: true, priceCents: true, pickupStart: true, pickupEnd: true, status: true } });
  return result(true, "Panier modifié.", serialize(saved));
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

export async function handOverBasketAction(id: string, _prev: unknown, form: FormData): Promise<BasketResult> {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  // Essais limités : par panier, puis par compte (un code à 4 caractères ne doit pas pouvoir être deviné par tâtonnement)
  if ((await isLimited("handover-basket", id, LIMITS.handoverBasket)) || (await isLimited("handover-user", user.id, LIMITS.handoverUser))) {
    return result(false, "Trop d’essais de code. Patientez quelques minutes, puis réessayez.");
  }
  const code = normalizePickupCode(String(form.get("code") ?? ""));
  const ok = isPickupCodeFormat(code) && (await handOverBasket(id, user.bakeryId, user.id, code));
  if (!ok) await Promise.all([consume("handover-basket", id, LIMITS.handoverBasket), consume("handover-user", user.id, LIMITS.handoverUser)]);
  return result(ok, ok ? "Remise confirmée." : "Vérifiez le code et le créneau de retrait.");
}

/** Retire le panier (reste visible, « Retiré »). Un panier réservé exige `confirmReserved` : la réservation est alors annulée. */
export async function withdrawBasketAction(id: string, confirmReserved: boolean, _prev: unknown, _form: FormData): Promise<BasketResult> {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const ok = await withdrawBasket(id, user.bakeryId, user.id, confirmReserved);
  return result(ok, ok ? "Panier retiré." : await conflict(id, user.bakeryId, "retiré"));
}

/** Supprime le panier de la liste (disponible non réservé, ou déjà retiré) ; la trace reste côté serveur */
export async function deleteBasketAction(id: string, _prev: unknown, _form: FormData): Promise<BasketResult> {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const ok = await deleteBasket(id, user.bakeryId, user.id);
  return result(ok, ok ? "Panier supprimé." : await conflict(id, user.bakeryId, "supprimé"));
}
