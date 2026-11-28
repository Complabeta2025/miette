import { basketsEnabled } from "@/lib/features";
import { timingSafeEqual } from "node:crypto";
import { sendDueReminders } from "@/lib/services/reminders";
import { ensureTodayRoutes } from "@/lib/services/routes";
import { flushOutbox } from "@/lib/notifications";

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
 * À appeler toutes les 5 à 15 minutes par un cron externe :
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/rappels
 * Envoie les rappels dus et génère la tournée du jour une fois l'heure limite passée.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  if (basketsEnabled()) {
    const emails = await flushOutbox();
    return Response.json({ ok: true, emailsRetried: emails.retried });
  }
  const reminders = await sendDueReminders();
  await ensureTodayRoutes();
  const emails = await flushOutbox();
  return Response.json({ ok: true, ...reminders, emailsRetried: emails.retried });
}
