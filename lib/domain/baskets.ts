import type { BasketStatus } from "@prisma/client";
import { parisDay, parisTime } from "./time";
import { PRODUCT_VISUALS } from "../products";
import type { CategoryCode, UnitCode } from "./types";

/** Convertit une date de retrait saisie en heure de Paris en instant. */
export function parisPickupInstant(local: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  for (const offset of ["+01:00", "+02:00"]) {
    const instant = new Date(local + offset);
    if (!Number.isNaN(instant.valueOf()) && `${parisDay(instant)}T${parisTime(instant)}` === local) return instant;
  }
  return null;
}

export function basketStatus(status: BasketStatus, pickupEnd: Date, now = new Date()): string {
  if ((status === "DISPONIBLE" || status === "RESERVE") && pickupEnd <= now) return "Créneau terminé";
  return { DISPONIBLE: "Disponible", RESERVE: "Réservé", RECUPERE: "Récupéré", RETIRE: "Retiré" }[status];
}

export interface BasketLine {
  category: CategoryCode;
  qty: number;
  unit: UnitCode;
}

const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const unitText = (l: BasketLine) => (l.unit === "KG" ? "kg" : l.qty > 1 ? "pièces" : "pièce");

/**
 * Compose les champs de publication (nom, contenu, quantité) à partir des catégories choisies :
 * l'écran de publication est structuré, le service de paniers garde ses champs texte et ses limites.
 */
export function composeBasket(lines: BasketLine[], name: string, note: string): { title: string; contents: string; quantity: string } {
  const label = (c: CategoryCode) => PRODUCT_VISUALS[c].label.toLowerCase();
  const detail = lines.map((l) => `${PRODUCT_VISUALS[l.category].label} : ${num(l.qty)} ${unitText(l)}`);
  const parts = lines.map((l) => (l.unit === "KG" ? `${num(l.qty)} kg de ${label(l.category)}` : `${num(l.qty)} ${l.category === "AUTRE" ? (l.qty > 1 ? "autres produits" : "autre produit") : label(l.category)}`));
  let quantity = parts.join(" · ");
  if (quantity.length > 60) quantity = `${lines.length} sortes de produits`;
  const kinds = lines.map((l) => (l.category === "AUTRE" ? "produits salés" : label(l.category)));
  const auto = `Panier ${kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} et ${kinds.at(-1)}` : (kinds[0] ?? "du soir")}`;
  const title = (name.trim() || auto).slice(0, 80);
  const contents = [...detail, ...(note.trim() ? ["", note.trim()] : [])].join("\n").slice(0, 1000);
  return { title, contents, quantity };
}

/** Assiette qui illustre un panier (texte libre des anciens paniers compris) */
export function basketCategory(text: string): CategoryCode {
  const t = text.toLowerCase();
  if (/viennoiser|croissant|brioche|chocolatine/.test(t)) return "VIENNOISERIE";
  if (/p[âa]tisser|tarte|[ée]clair|entremets/.test(t)) return "PATISSERIE";
  if (/\bpain|baguette|miche/.test(t)) return "PAIN";
  return /quiche|sandwich|sal[ée]/.test(t) ? "AUTRE" : "PAIN";
}
