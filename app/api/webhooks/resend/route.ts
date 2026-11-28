import { applyProviderEvent, verifyWebhook } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/** Reçoit les événements Resend (rebonds, plaintes, retards) ; signature Svix obligatoire */
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook non configuré", { status: 404 });
  const body = await req.text();
  const ok = verifyWebhook(secret, { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") }, body);
  if (!ok) return new Response("Signature invalide", { status: 401 });
  try {
    await applyProviderEvent(JSON.parse(body));
  } catch {
    return new Response("Événement invalide", { status: 400 });
  }
  return Response.json({ ok: true });
}
