import "server-only";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "./db";
import type { AppRole } from "./auth-rules";
import { basketsEnabled } from "./features";
import { LEGAL_VERSION } from "./legal";

/** Session dont le compte n'existe plus (base réinitialisée) ou a été désactivé */
export const EXPIRED_SESSION_URL = "/api/session-expiree";

/**
 * Garde serveur (défense en profondeur, en plus du middleware).
 * Vérifie en base que le compte existe toujours, est actif et a toujours ce rôle :
 * sinon la session est fermée proprement.
 */
export async function requireRole(role: AppRole) {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  if (session.user.role !== role) redirect("/");
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { active: true, role: true, bakeryId: true, termsVersion: true, collector: { select: { id: true, active: true } } },
  });
  if (!dbUser || !dbUser.active || dbUser.role !== role) redirect(EXPIRED_SESSION_URL);
  // Nouvelle version des CGU : acceptation obligatoire avant d'utiliser l'application
  if (dbUser.termsVersion !== LEGAL_VERSION) redirect("/compte/cgu");
  return {
    ...session.user,
    bakeryId: dbUser.bakeryId,
    collectorId: dbUser.collector?.active ? dbUser.collector.id : null,
  };
}

export async function requireBakery() {
  const u = await requireRole("BAKERY");
  if (!u.bakeryId) redirect(EXPIRED_SESSION_URL);
  const bakery = await prisma.bakery.findUnique({ where: { id: u.bakeryId }, select: { id: true } });
  if (!bakery) redirect(EXPIRED_SESSION_URL);
  return { ...u, bakeryId: u.bakeryId };
}

export async function requireCollector() {
  const u = await requireRole("COLLECTOR");
  if (!u.collectorId) redirect(EXPIRED_SESSION_URL);
  return { ...u, collectorId: u.collectorId };
}

/** Pour les route handlers : renvoie l'utilisateur (vérifié en base) ou null */
export async function currentUserWithRole(role: AppRole) {
  const session = await auth();
  if (!session?.user || session.user.role !== role) return null;
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { active: true, role: true, bakeryId: true, termsVersion: true, collector: { select: { id: true, active: true } } },
  });
  if (!dbUser || !dbUser.active || dbUser.role !== role || dbUser.termsVersion !== LEGAL_VERSION) return null;
  return { ...session.user, bakeryId: dbUser.bakeryId, collectorId: dbUser.collector?.active ? dbUser.collector.id : null };
}

/** Utilisateur connecté, vérifié en base (actif, CGU à jour), quel que soit son rôle ; null sinon */
export async function currentActiveUser() {
  const session = await auth();
  if (!session?.user) return null;
  const u = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, active: true, role: true, bakeryId: true, termsVersion: true, collector: { select: { id: true, active: true } } },
  });
  if (!u || !u.active || u.termsVersion !== LEGAL_VERSION) return null;
  return { id: u.id, role: u.role, bakeryId: u.bakeryId, collectorId: u.collector?.active ? u.collector.id : null };
}

/** Pour la page de connexion : la session pointe-t-elle encore vers un compte actif ? */
export async function sessionIsAlive(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { active: true } });
  return !!u?.active;
}

export async function requirePicker() {
  if (!basketsEnabled()) notFound();
  const session = await auth();
  return session?.user.role === "COLLECTOR" ? requireCollector() : requireRole("PICKER");
}
