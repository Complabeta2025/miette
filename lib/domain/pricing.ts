/** Prix et montants : tout est stocké en centimes pour éviter les erreurs d'arrondi */

/** "2,50" | "2.5" | 2.5 → 250 ; null si vide ou invalide */
export function parseEuros(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/\s|€/g, "").replace(",", ".");
  if (s === "") return null;
  const v = Number(s);
  if (!Number.isFinite(v) || v < 0) return null;
  return Math.round(v * 100);
}

/**
 * Règle d'arrondi unique : au centime le plus proche, la moitié (0,5 centime) arrondie vers le haut.
 * Une petite tolérance absorbe l'erreur binaire (2,35 × 250 = 587,4999… → 588).
 */
export function roundCents(n: number): number {
  return Math.floor(n + 0.5 + 1e-9);
}

/** Montant d'une ligne : quantité × prix unitaire, arrondi au centime (règle `roundCents`) */
export function lineTotalCents(qty: number, unitPriceCents: number): number {
  return roundCents(qty * unitPriceCents);
}

export interface SettlementLine {
  mode: "DON" | "VENTE";
  unit: "KG" | "PIECES";
  unitPriceCents: number | null;
  /** Poids net pesé par le collecteur pour la ligne (kg) */
  actualKg: number;
  /** Pièces effectivement prises (lignes à la pièce) */
  piecesTaken: number | null;
}

/**
 * Espèces dues sur les quantités réellement acceptées : au kg pesé pour une ligne au kg,
 * au nombre de pièces prises pour une ligne à la pièce. Un don vaut toujours 0.
 */
export function cashDueCents(lines: SettlementLine[]): number {
  return lines.reduce((total, l) => {
    if (l.mode !== "VENTE" || !l.unitPriceCents) return total;
    const qty = l.unit === "KG" ? l.actualKg : (l.piecesTaken ?? 0);
    return total + lineTotalCents(qty, l.unitPriceCents);
  }, 0);
}

/** Modalité de règlement unique : en espèces, remis en main propre au moment de l'enlèvement */
export const CASH_NOTICE = "Paiement en espèces, remis en main propre par le collecteur lors de l’enlèvement.";
/** Modalité de règlement d'un panier : en espèces, à la boulangerie, au moment du retrait */
export const BASKET_CASH_NOTICE = "Paiement en espèces, remis à la boulangerie au moment du retrait.";
export const CASH_SHORT = "Paiement en espèces à l’enlèvement";

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** 1250 → "12,50 €" */
export function formatEuros(cents: number): string {
  return eur.format(cents / 100);
}

/** Valeur d'un champ de saisie : 250 → "2,50" */
export function centsToInput(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ",");
}
