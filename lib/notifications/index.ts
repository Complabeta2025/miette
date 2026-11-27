import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Envoi d'email. Avec RESEND_API_KEY : API Resend. Sinon (local) : stub qui écrit
 * le message dans la console et dans .mail-outbox/ — aucun email réel n'est envoyé.
 */
export async function sendEmail(msg: EmailMessage): Promise<{ ok: boolean; via: "resend" | "stub" }> {
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Mie claire <no-reply@example.org>",
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
      }),
    });
    if (!res.ok) console.error("[email] Resend a refusé l'envoi", res.status, await res.text());
    return { ok: res.ok, via: "resend" };
  }
  const dir = path.join(process.cwd(), ".mail-outbox");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${msg.to.replace(/[^a-z0-9@.]/gi, "_")}.txt`);
  await writeFile(file, `À : ${msg.to}\nObjet : ${msg.subject}\n\n${msg.text}\n`, "utf8");
  console.log(`[email:stub] → ${msg.to} | ${msg.subject}`);
  return { ok: true, via: "stub" };
}

export function appUrl(p = "/"): string {
  return new URL(p, process.env.APP_URL ?? "http://localhost:3000").toString();
}
