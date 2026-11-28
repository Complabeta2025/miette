import { currentActiveUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { readStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Sert une photo privée. Contrôle d'accès à chaque lecture :
 *  - l'administration voit toutes les photos ;
 *  - une boulangerie ne voit que les photos de SES déclarations et de SES arrêts ;
 *  - un collecteur ne voit que celles des boutiques de SES tournées.
 * Une photo qui n'appartient à rien (orpheline) n'est servie à personne.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const user = await currentActiveUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { path } = await params;
  const rel = path.join("/");
  const url = `/api/fichiers/${rel}`;

  let allowed = false;
  if (user.role === "ADMIN") {
    allowed =
      (await prisma.pickupDeclaration.count({ where: { photoUrl: url } })) > 0 || (await prisma.pickupStop.count({ where: { photoUrl: url } })) > 0;
  } else if (user.role === "BAKERY" && user.bakeryId) {
    allowed =
      (await prisma.pickupDeclaration.count({ where: { photoUrl: url, bakeryId: user.bakeryId } })) > 0 ||
      (await prisma.pickupStop.count({ where: { photoUrl: url, bakeryId: user.bakeryId } })) > 0;
  } else if (user.role === "COLLECTOR" && user.collectorId) {
    const stops = await prisma.pickupStop.findMany({ where: { route: { collectorId: user.collectorId } }, select: { bakeryId: true, route: { select: { date: true } }, photoUrl: true } });
    allowed =
      stops.some((s) => s.photoUrl === url) ||
      (await prisma.pickupDeclaration.count({
        where: { photoUrl: url, OR: stops.map((s) => ({ bakeryId: s.bakeryId, date: s.route.date })) },
      })) > 0;
  }
  if (!allowed) return new Response("Introuvable", { status: 404 }); // 404 : ne confirme pas l'existence du fichier

  const f = await readStored(rel);
  if (!f) return new Response("Introuvable", { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": f.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}
