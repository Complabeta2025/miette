import "server-only";
import { Prisma } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { computeAuditHash, GENESIS_HASH, verifyChain } from "./domain/audit-hash";

/** Verrou consultatif PostgreSQL pour sérialiser l'écriture de la chaîne */
const AUDIT_LOCK_KEY = 727001;

/**
 * Ajoute une entrée au journal d'audit, dans la transaction appelante.
 * Le chaînage SHA-256 permet de détecter toute altération a posteriori ;
 * un trigger PostgreSQL interdit UPDATE et DELETE.
 */
export async function appendAudit(
  tx: Tx,
  e: { actorId: string | null; action: string; entity: string; entityId: string; payload?: unknown },
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
  const last = await tx.auditLog.findFirst({ orderBy: { id: "desc" }, select: { hash: true } });
  const prevHash = last?.hash ?? GENESIS_HASH;
  const at = new Date();
  const payload = JSON.parse(JSON.stringify(e.payload ?? {}));
  const hash = computeAuditHash(prevHash, {
    at: at.toISOString(),
    actorId: e.actorId,
    action: e.action,
    entity: e.entity,
    entityId: e.entityId,
    payload,
  });
  await tx.auditLog.create({
    data: {
      at,
      actorId: e.actorId,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId,
      payload: payload as Prisma.InputJsonValue,
      prevHash,
      hash,
    },
  });
}

/** Raccourci hors transaction */
export function audit(e: Parameters<typeof appendAudit>[1]) {
  return prisma.$transaction((tx) => appendAudit(tx, e));
}

/** Vérifie l'intégrité de tout le journal */
export async function verifyAuditLog(): Promise<{ ok: boolean; count: number; brokenAtId?: string }> {
  const rows = await prisma.auditLog.findMany({ orderBy: { id: "asc" } });
  const idx = verifyChain(
    rows.map((r) => ({
      at: r.at.toISOString(),
      actorId: r.actorId,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      payload: r.payload,
      prevHash: r.prevHash,
      hash: r.hash,
    })),
  );
  return idx === -1 ? { ok: true, count: rows.length } : { ok: false, count: rows.length, brokenAtId: String(rows[idx].id) };
}
