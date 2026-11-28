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

/** Montant d'une ligne : quantité × prix unitaire, arrondi au centime */
export function lineTotalCents(qty: number, unitPriceCents: number): number {
  return Math.round(qty * unitPriceCents);
}

/** Modalité de règlement unique : en espèces, remis en main propre au moment de l'enlèvement */
export const CASH_NOTICE = "Paiement en espèces, remis en main propre par le collecteur lors de l’enlèvement.";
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
