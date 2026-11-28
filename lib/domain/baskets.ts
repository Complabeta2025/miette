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

/**
 * Relit le contenu d'un panier composé par `composeBasket` : lignes « Pain : 2 kg », puis une note éventuelle.
 * Un ancien panier en texte libre n'a pas ces lignes : tout son texte devient la note.
 */
export function parseBasketLines(contents: string): { lines: BasketLine[]; note: string } {
  const labels = Object.fromEntries((Object.keys(PRODUCT_VISUALS) as CategoryCode[]).map((c) => [PRODUCT_VISUALS[c].label, c])) as Record<string, CategoryCode>;
  const rows = contents.split(/\r?\n/);
  const lines: BasketLine[] = [];
  let i = 0;
  for (; i < rows.length; i++) {
    const m = /^(.+?) : ([\d\s\u00a0\u202f.,]+) (kg|pièces?)$/.exec(rows[i]);
    const category = m ? labels[m[1]] : undefined;
    if (!m || !category) break;
    const qty = Number(m[2].replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
    if (!Number.isFinite(qty) || qty <= 0 || lines.some((l) => l.category === category)) break;
    lines.push({ category, qty, unit: m[3] === "kg" ? "KG" : "PIECES" });
  }
  if (lines.length === 0) return { lines: [], note: contents.trim() };
  return { lines, note: rows.slice(i).join("\n").trim() };
}

/** Jour et heure de Paris d'un instant, pour préremplir le formulaire de modification */
export function parisParts(instant: Date): { day: string; time: string } {
  return { day: parisDay(instant), time: parisTime(instant) };
}
