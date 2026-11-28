import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

/**
 * Limitation des tentatives sur les points publics (connexion, inscription, réinitialisation).
 * Compteurs par fenêtre fixe stockés en base : aucun service supplémentaire, valable avec plusieurs instances.
 * Les clés sont hachées : ni e-mail ni IP en clair dans la table.
 */
export interface Limit {
  /** Nombre d'événements autorisés par fenêtre */
  max: number;
  /** Durée de la fenêtre en secondes */
  windowSec: number;
}

export const LIMITS = {
  loginEmail: { max: 8, windowSec: 15 * 60 },
  loginIp: { max: 40, windowSec: 15 * 60 },
  signupIp: { max: 5, windowSec: 60 * 60 },
  forgotIp: { max: 10, windowSec: 60 * 60 },
  resetIp: { max: 10, windowSec: 60 * 60 },
  /** Saisie du code de retrait : essais ratés par panier, puis par compte boulangerie */
  handoverBasket: { max: 5, windowSec: 15 * 60 },
  handoverUser: { max: 20, windowSec: 15 * 60 },
} as const satisfies Record<string, Limit>;

const hashKey = (k: string) => createHash("sha256").update(k).digest("hex").slice(0, 32);
const windowOf = (now: number, sec: number) => new Date(Math.floor(now / (sec * 1000)) * sec * 1000);

/** IP du client telle que transmise par le reverse proxy (Caddy) ; "inconnue" sinon */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  return xff?.split(",")[0]?.trim() || headers.get("x-real-ip") || "inconnue";
}

/** Vrai si la limite est déjà atteinte pour cette clé (sans compter) */
export async function isLimited(scope: string, id: string, limit: Limit, now = Date.now()): Promise<boolean> {
  const row = await prisma.rateLimitHit.findUnique({
    where: { key_windowStart: { key: `${scope}:${hashKey(id)}`, windowStart: windowOf(now, limit.windowSec) } },
  });
  return (row?.count ?? 0) >= limit.max;
}

/** Compte un événement ; renvoie false si la limite de la fenêtre est dépassée par cet événement */
export async function consume(scope: string, id: string, limit: Limit, now = Date.now()): Promise<boolean> {
  const key = `${scope}:${hashKey(id)}`;
  const windowStart = windowOf(now, limit.windowSec);
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitHit" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimitHit"."count" + 1
    RETURNING "count"`;
  if (Math.random() < 0.02) {
    // Ménage opportuniste des fenêtres de plus de 24 h
    await prisma.rateLimitHit.deleteMany({ where: { windowStart: { lt: new Date(now - 24 * 3600 * 1000) } } });
  }
  return (rows[0]?.count ?? 1) <= limit.max;
}
