import { basketsEnabled } from "@/lib/features";
import { currentUserWithRole } from "@/lib/session";
import { prisma } from "@/lib/db";
import { stopUpdateSchema } from "@/lib/validation/stop";
import { recordStop, StopError } from "@/lib/services/collector";
import { savePhoto, UploadError } from "@/lib/storage";

/**
 * Enregistre un enlèvement (multipart : `payload` JSON + `photo` optionnelle).
 * Utilisé en direct ou par la file de synchronisation hors ligne ; idempotent via `clientId`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (basketsEnabled()) return Response.json({ error: "Le retrait libre est actif." }, { status: 409 });
  const { id } = await params;
  const collectorUser = await currentUserWithRole("COLLECTOR");
  // Procédure de secours : l'administration peut saisir le résultat d'un arrêt au nom du collecteur de la tournée (tracé : actorId = admin)
  const adminUser = collectorUser ? null : await currentUserWithRole("ADMIN");
  let user: { id: string; collectorId: string | null } | null = collectorUser;
  if (adminUser) {
    const stop = await prisma.pickupStop.findUnique({ where: { id }, select: { route: { select: { collectorId: true } } } });
    user = stop ? { id: adminUser.id, collectorId: stop.route.collectorId } : null;
  }
  if (!user?.collectorId) return Response.json({ error: "Non autorisé" }, { status: 401 });
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return Response.json({ error: "Requête invalide" }, { status: 400 });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return Response.json({ error: "Données invalides" }, { status: 400 });
  }
  const parsed = stopUpdateSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Données invalides" }, { status: 422 });
  try {
    const photo = fd.get("photo");
    const photoUrl = await savePhoto(photo instanceof File ? photo : null);
    const r = await recordStop({ stopId: id, collectorId: user.collectorId, actorId: user.id, input: parsed.data, photoUrl });
    return Response.json({ ok: true, duplicate: r.duplicate, status: r.stop.status });
  } catch (e) {
    if (e instanceof StopError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
