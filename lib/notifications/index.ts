import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { render, type EmailKind } from "./templates";

export function appUrl(p = "/"): string {
  return new URL(p, process.env.APP_URL ?? "http://localhost:3000").toString();
}

/** Reprises bornées : 1 min, 5 min, 15 min, 1 h, puis abandon (statut FAILED, visible par l'admin) */
export const RETRY_DELAYS_MIN = [1, 5, 15, 60] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MIN.length + 1;

/** Les liens à usage unique (réinitialisation) ne restent pas en base une fois l'envoi terminé */
const SENSITIVE = new Set<string>(["password-reset"]);
const REDACTED = { text: "[contenu effacé : lien à usage unique]", html: "[contenu effacé : lien à usage unique]" } as const;

export interface QueueParams {
  kind: EmailKind;
  to: string;
  /** Identifie l'événement : un même (événement, destinataire) n'est jamais envoyé deux fois */
  dedupeKey: string;
  data: Record<string, string>;
}

interface SendResult {
  ok: boolean;
  /** Erreur définitive (adresse invalide, clé refusée) : inutile de réessayer */
  permanent?: boolean;
  providerId?: string;
  error?: string;
}

/** Envoi réel via Resend, ou écriture locale (simulacre) si RESEND_API_KEY est absente — réservé à la recette locale */
async function deliver(m: { to: string; subject: string; text: string; html: string }): Promise<SendResult & { via: "resend" | "stub" }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    const dir = path.join(process.cwd(), ".mail-outbox");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${m.to.replace(/[^a-z0-9@.]/gi, "_")}.txt`);
    await writeFile(file, `À : ${m.to}\nObjet : ${m.subject}\n\n${m.text}\n`, "utf8");
    console.log(`[email:stub] → ${m.to} | ${m.subject}`);
    return { ok: true, via: "stub" };
  }
  try {
    const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Loopain <no-reply@example.org>",
        to: [m.to],
        reply_to: process.env.EMAIL_REPLY_TO || undefined,
        subject: m.subject,
        text: m.text,
        html: m.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (res.ok) return { ok: true, via: "resend", providerId: body.id };
    // 4xx (hors 408/429) : définitif ; 5xx, 408, 429 : transitoire
    const permanent = res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429;
    return { ok: false, via: "resend", permanent, error: `Resend ${res.status} : ${body.message ?? "refus"}` };
  } catch (e) {
    return { ok: false, via: "resend", error: e instanceof Error ? e.message : String(e) };
  }
}

async function attempt(id: string): Promise<void> {
  const row = await prisma.emailOutbox.findUnique({ where: { id } });
  if (!row || row.status !== "PENDING") return;
  const suppressed = await prisma.emailSuppression.findUnique({ where: { email: row.to } });
  if (suppressed) {
    await prisma.emailOutbox.update({ where: { id }, data: { status: "SUPPRESSED", lastError: `Adresse supprimée (${suppressed.reason})` } });
    return;
  }
  const r = await deliver(row);
  const attempts = row.attempts + 1;
  if (r.ok) {
    await prisma.emailOutbox.update({
      where: { id },
      data: { status: "SENT", attempts, sentAt: new Date(), providerId: r.providerId ?? null, lastError: null, ...(SENSITIVE.has(row.kind) ? REDACTED : {}) },
    });
    return;
  }
  const giveUp = r.permanent || attempts >= MAX_ATTEMPTS;
  await prisma.emailOutbox.update({
    where: { id },
    data: {
      attempts,
      lastError: r.error ?? "Échec d'envoi",
      status: giveUp ? "FAILED" : "PENDING",
      nextAttemptAt: new Date(Date.now() + (RETRY_DELAYS_MIN[attempts - 1] ?? 60) * 60_000),
      ...(giveUp && SENSITIVE.has(row.kind) ? REDACTED : {}),
    },
  });
  if (giveUp) console.error(`[email] abandon après ${attempts} tentative(s) → ${row.to} | ${row.subject} | ${r.error}`);
}

/**
 * Met un e-mail en file (dédupliqué) et tente un premier envoi. Ne lève JAMAIS d'exception :
 * l'action métier (déclaration, collecte, activation…) reste enregistrée même si le fournisseur est en panne ;
 * les échecs sont repris par `flushOutbox` puis visibles dans l'administration.
 */
export async function queueEmail(p: QueueParams): Promise<{ queued: boolean }> {
  try {
    const r = render(p.kind, p.data);
    const created = await prisma.emailOutbox.createMany({
      data: [{ dedupeKey: `${p.dedupeKey}|${p.to}`, kind: p.kind, to: p.to, subject: r.subject, text: r.text, html: r.html }],
      skipDuplicates: true,
    });
    if (created.count === 0) return { queued: false };
    const row = await prisma.emailOutbox.findUnique({ where: { dedupeKey: `${p.dedupeKey}|${p.to}` } });
    if (row) await attempt(row.id);
    return { queued: true };
  } catch (e) {
    console.error("[email] mise en file impossible", e);
    return { queued: false };
  }
}

/** Reprend les envois en attente dont l'heure de reprise est passée (appelé par la tâche planifiée) */
export async function flushOutbox(now = new Date()): Promise<{ retried: number }> {
  const due = await prisma.emailOutbox.findMany({ where: { status: "PENDING", nextAttemptAt: { lte: now } }, take: 50, orderBy: { nextAttemptAt: "asc" } });
  for (const row of due) await attempt(row.id);
  return { retried: due.length };
}

/**
 * Vérifie la signature d'un webhook Resend (format Svix : `id.timestamp.corps`, HMAC-SHA256, secret « whsec_… »).
 * Les messages de plus de 5 minutes sont refusés (rejeu).
 */
export function verifyWebhook(secret: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, body: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  if (Math.abs(nowSec - Number(headers.timestamp)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${headers.id}.${headers.timestamp}.${body}`).digest("base64");
  return headers.signature.split(" ").some((part) => {
    const sig = part.split(",")[1];
    if (!sig) return false;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

/** Applique un événement Resend (rebond, plainte, retard) à la file et à la liste de suppression */
export async function applyProviderEvent(evt: { type: string; data?: { email_id?: string; to?: string[] } }): Promise<void> {
  const providerId = evt.data?.email_id;
  if (!providerId) return;
  const row = await prisma.emailOutbox.findFirst({ where: { providerId } });
  if (!row) return;
  if (evt.type === "email.bounced" || evt.type === "email.complained") {
    await prisma.$transaction([
      prisma.emailOutbox.update({ where: { id: row.id }, data: { status: "BOUNCED", lastError: evt.type === "email.bounced" ? "Rebond" : "Plainte" } }),
      prisma.emailSuppression.upsert({ where: { email: row.to }, create: { email: row.to, reason: evt.type === "email.bounced" ? "rebond" : "plainte" }, update: {} }),
    ]);
  } else if (evt.type === "email.delivery_delayed") {
    await prisma.emailOutbox.update({ where: { id: row.id }, data: { lastError: "Livraison retardée" } });
  }
}
