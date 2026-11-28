import { createHash, randomBytes } from "node:crypto";

/** Jeton aléatoire (envoyé par e-mail) et son empreinte (seule stockée en base) */
export function newResetToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const RESET_TOKEN_TTL_MINUTES = 60;
export const RESET_MAX_PER_HOUR = 3;

/** Le jeton est-il utilisable maintenant ? */
export function isTokenUsable(t: { expiresAt: Date; usedAt: Date | null }, now = new Date()): boolean {
  return t.usedAt === null && t.expiresAt.getTime() > now.getTime();
}
