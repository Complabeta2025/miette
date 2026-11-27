import type { CategoryCode, PieceToKg, UnitCode } from "./types";
import { DEFAULT_PIECE_TO_KG } from "./types";

/** Convertit une quantité déclarée en kg (arrondi à 0,1 kg) */
export function toKg(
  qty: number,
  unit: UnitCode,
  category: CategoryCode,
  pieceToKg: Partial<PieceToKg> = DEFAULT_PIECE_TO_KG,
): number {
  if (!Number.isFinite(qty) || qty < 0) return 0;
  const kg = unit === "KG" ? qty : qty * (pieceToKg[category] ?? DEFAULT_PIECE_TO_KG[category]);
  return Math.round(kg * 10) / 10;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function formatKg(n: number): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n)} kg`;
}
