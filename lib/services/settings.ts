import "server-only";
import { prisma } from "@/lib/db";
import { DEFAULT_PIECE_TO_KG, type PieceToKg } from "@/lib/domain/types";

export async function getSettings() {
  const s = await prisma.settings.findUnique({ where: { id: 1 } });
  if (s) return { ...s, pieceToKg: { ...DEFAULT_PIECE_TO_KG, ...(s.pieceToKg as Partial<PieceToKg>) } };
  // Valeurs par défaut si le seed n'a pas été lancé
  const created = await prisma.settings.create({
    data: { id: 1, pieceToKg: DEFAULT_PIECE_TO_KG, depotName: "Dépôt", depotLat: 48.8612, depotLng: 2.3797 },
  });
  return { ...created, pieceToKg: DEFAULT_PIECE_TO_KG };
}
export type AppSettings = Awaited<ReturnType<typeof getSettings>>;
