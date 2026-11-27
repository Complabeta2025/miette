import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { AppRole } from "./auth-rules";

/** Garde serveur (défense en profondeur, en plus du middleware) */
export async function requireRole(role: AppRole) {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  if (session.user.role !== role) redirect("/");
  return session.user;
}

export async function requireBakery() {
  const u = await requireRole("BAKERY");
  if (!u.bakeryId) redirect("/connexion");
  return { ...u, bakeryId: u.bakeryId };
}

export async function requireCollector() {
  const u = await requireRole("COLLECTOR");
  if (!u.collectorId) redirect("/connexion");
  return { ...u, collectorId: u.collectorId };
}

/** Pour les route handlers : renvoie l'utilisateur ou null */
export async function currentUserWithRole(role: AppRole) {
  const session = await auth();
  if (!session?.user || session.user.role !== role) return null;
  return session.user;
}
