import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { bakeryForecast } from "@/lib/services/forecast";
import { forecastEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * À appeler une fois par jour (en fin d'après-midi) :
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/previsions
 * Met à jour la météo et enregistre la prévision de chaque boulangerie pour le prochain jour d'ouverture,
 * ce qui permet de mesurer ensuite la précision réellement obtenue.
 */
export async function GET(req: Request) {
  if (!forecastEnabled()) return new Response("Not found", { status: 404 });
  if (!authorized(req)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  const bakeries = await prisma.bakery.findMany({ where: { active: true }, select: { id: true } });
  let done = 0;
  let waiting = 0;
  for (const b of bakeries) {
    const f = await bakeryForecast(b.id);
    if (f.result.kgRounded === null) waiting++;
    else done++;
  }
  return Response.json({ ok: true, bakeries: bakeries.length, forecasts: done, notEnoughData: waiting });
}
