import { createHash } from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export interface AuditEntry {
  at: string; // ISO
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string;
  payload: unknown;
}

/** JSON canonique (clés triées) pour un hash stable */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const obj = v as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

export function computeAuditHash(prevHash: string, e: AuditEntry): string {
  return createHash("sha256").update(prevHash).update("|").update(canonicalJson(e)).digest("hex");
}

/** Vérifie une chaîne d'entrées ordonnées ; renvoie l'index de la première rupture ou -1 */
export function verifyChain(rows: (AuditEntry & { prevHash: string; hash: string })[]): number {
  let prev = GENESIS_HASH;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const { prevHash, hash, ...entry } = r;
    if (prevHash !== prev || computeAuditHash(prev, entry) !== hash) return i;
    prev = hash;
  }
  return -1;
}
