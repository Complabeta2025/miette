"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { appendAudit, audit } from "@/lib/audit";
import { requireRole } from "@/lib/session";
import { bakerySchema, collectorSchema, destinationSchema, formToObject, settingsSchema, userSchema } from "@/lib/validation/admin";
import { applyCorrection, DeclarationError } from "@/lib/services/declarations";
import { cancelStop, generateRoutes, moveStop, PlanError, RouteLockedError, validateRoute } from "@/lib/services/routes";
import type { FormResult } from "@/components/admin/action-form";
import { CATEGORIES } from "@/lib/domain/types";
import { dayToDate } from "@/lib/domain/time";
import { geocode } from "@/lib/geocode";
import { appUrl, queueEmail } from "@/lib/notifications";
import { BRAND } from "@/lib/brand";

const fail = (message: string): FormResult => ({ ok: false, message });
const firstIssue = (e: { issues: { message: string }[] }) => fail(e.issues[0]?.message ?? "Données invalides.");

// ---------- Boulangeries ----------

export async function saveBakery(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id") ?? "");
  const parsed = bakerySchema.safeParse(formToObject(fd, ["closedDays"]));
  // La production moyenne n'est plus saisie dans le pilote : on conserve la valeur déjà enregistrée.
  if (parsed.success) delete (parsed.data as Record<string, unknown>).avgDailyProductionKg;
  if (!parsed.success) return firstIssue(parsed.error);
  const b = id
    ? await prisma.bakery.update({ where: { id }, data: parsed.data })
    : await prisma.bakery.create({ data: parsed.data });
  await audit({ actorId: admin.id, action: id ? "BOULANGERIE_MODIFIEE" : "BOULANGERIE_CREEE", entity: "Bakery", entityId: b.id, payload: parsed.data });
  revalidatePath("/admin/boulangeries");
  if (!id) redirect(`/admin/boulangeries/${b.id}`);
  return { ok: true, message: "Boulangerie enregistrée." };
}

export async function toggleBakery(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const b = await prisma.bakery.findUniqueOrThrow({ where: { id } });
  await prisma.bakery.update({ where: { id }, data: { active: !b.active } });
  await audit({ actorId: admin.id, action: b.active ? "BOULANGERIE_DESACTIVEE" : "BOULANGERIE_ACTIVEE", entity: "Bakery", entityId: id });
  revalidatePath("/admin/boulangeries");
  return { ok: true, message: b.active ? "Boulangerie désactivée." : "Boulangerie réactivée." };
}

/** Géocodage d'une adresse (formulaire boulangerie) */
export async function geocodeAddress(q: string): Promise<{ lat: number; lng: number; label: string } | null> {
  await requireRole("ADMIN");
  return geocode(q);
}

/** Valide une inscription en ligne : active la boulangerie et ses comptes */
export async function approveBakery(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const b = await prisma.bakery.findUniqueOrThrow({ where: { id }, include: { users: { select: { email: true } } } });
  await prisma.$transaction(async (tx) => {
    await tx.bakery.update({ where: { id }, data: { active: true, pendingApproval: false } });
    await tx.user.updateMany({ where: { bakeryId: id }, data: { active: true } });
    await appendAudit(tx, { actorId: admin.id, action: "INSCRIPTION_VALIDEE", entity: "Bakery", entityId: id });
  });
  await Promise.all(
    b.users.map((u) =>
      queueEmail({
        kind: "account-activated",
        to: u.email,
        dedupeKey: `activated:${id}`,
        data: { contactName: b.contactName ?? "", bakeryName: b.name, cutoff: b.declarationCutoff.replace(":", " h "), windowStart: b.pickupWindowStart.replace(":", " h "), windowEnd: b.pickupWindowEnd.replace(":", " h "), url: appUrl("/connexion") },
      }),
    ),
  );
  revalidatePath("/admin/boulangeries");
  revalidatePath("/admin");
  return { ok: true, message: "Inscription validée : la boulangerie et son compte sont actifs." };
}

// ---------- Destinations ----------

export async function saveDestination(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id") ?? "");
  const parsed = destinationSchema.safeParse(formToObject(fd, ["acceptedCategories"]));
  if (!parsed.success) return firstIssue(parsed.error);
  const d = id
    ? await prisma.destination.update({ where: { id }, data: parsed.data })
    : await prisma.destination.create({ data: parsed.data });
  await audit({ actorId: admin.id, action: id ? "DESTINATION_MODIFIEE" : "DESTINATION_CREEE", entity: "Destination", entityId: d.id, payload: parsed.data });
  revalidatePath("/admin/destinations");
  return { ok: true, message: id ? "Destination enregistrée." : "Destination créée." };
}

export async function toggleDestination(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const d = await prisma.destination.findUniqueOrThrow({ where: { id } });
  await prisma.destination.update({ where: { id }, data: { active: !d.active } });
  await audit({ actorId: admin.id, action: d.active ? "DESTINATION_DESACTIVEE" : "DESTINATION_ACTIVEE", entity: "Destination", entityId: id });
  revalidatePath("/admin/destinations");
  return { ok: true, message: d.active ? "Destination désactivée." : "Destination réactivée." };
}

// ---------- Utilisateurs et collecteurs ----------

export async function createUser(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const parsed = userSchema.safeParse(formToObject(fd));
  if (!parsed.success) return firstIssue(parsed.error);
  const { password, transportMode, capacityKg, ...u } = parsed.data;
  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { ...u, bakeryId: u.role === "BAKERY" ? u.bakeryId : null, passwordHash: await bcrypt.hash(password, 10) },
      });
      if (u.role === "COLLECTOR") {
        await tx.collector.create({
          data: { userId: created.id, transportMode, capacityKg: capacityKg ?? (transportMode === "VELO_CARGO" ? 80 : 500) },
        });
      }
      await appendAudit(tx, { actorId: admin.id, action: "UTILISATEUR_CREE", entity: "User", entityId: created.id, payload: { role: u.role, email: u.email } });
      return created;
    });
    revalidatePath("/admin/utilisateurs");
    return { ok: true, message: `Compte créé pour ${user.email}.` };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("Cet email est déjà utilisé.");
    throw e;
  }
}

export async function toggleUser(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  if (id === admin.id) return fail("Vous ne pouvez pas désactiver votre propre compte.");
  const u = await prisma.user.findUniqueOrThrow({ where: { id } });
  await prisma.user.update({ where: { id }, data: { active: !u.active } });
  await audit({ actorId: admin.id, action: u.active ? "UTILISATEUR_DESACTIVE" : "UTILISATEUR_ACTIVE", entity: "User", entityId: id });
  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: u.active ? "Compte désactivé." : "Compte réactivé." };
}

export async function resetPassword(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return fail("8 caractères minimum.");
  await prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  await audit({ actorId: admin.id, action: "MOT_DE_PASSE_REINITIALISE", entity: "User", entityId: id });
  return { ok: true, message: "Mot de passe modifié." };
}

export async function saveCollector(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const parsed = collectorSchema.safeParse(formToObject(fd));
  if (!parsed.success) return firstIssue(parsed.error);
  await prisma.collector.update({ where: { id }, data: parsed.data });
  await audit({ actorId: admin.id, action: "COLLECTEUR_MODIFIE", entity: "Collector", entityId: id, payload: parsed.data });
  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: "Collecteur enregistré." };
}

// ---------- Paramètres ----------

export async function saveSettings(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const parsed = settingsSchema.safeParse(formToObject(fd));
  if (!parsed.success) return firstIssue(parsed.error);
  const { piece_PAIN, piece_VIENNOISERIE, piece_PATISSERIE, piece_AUTRE, ...rest } = parsed.data;
  const pieceToKg = { PAIN: piece_PAIN, VIENNOISERIE: piece_VIENNOISERIE, PATISSERIE: piece_PATISSERIE, AUTRE: piece_AUTRE };
  await prisma.settings.update({ where: { id: 1 }, data: { ...rest, pieceToKg } });
  await audit({ actorId: admin.id, action: "PARAMETRES_MODIFIES", entity: "Settings", entityId: "1", payload: { ...rest, pieceToKg } });
  revalidatePath("/admin");
  return { ok: true, message: "Paramètres enregistrés." };
}

// ---------- Tournées ----------

export async function generateRoutesAction(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const day = String(fd.get("day"));
  try {
    const r = await generateRoutes(day, admin.id);
    revalidatePath("/admin/tournees");
    if (r.routes.length === 0) return { ok: true, message: "Aucune déclaration à collecter pour ce jour." };
    return {
      ok: true,
      message: `${r.routes.length} tournée(s) calculée(s) — ${r.plan.totalKg} kg estimés (distances estimées : ${r.source === "osrm" ? "OSRM" : "vol d'oiseau × détour"}).${r.plan.needsReload ? " Charge supérieure à un chargement : retour au dépôt entre deux rotations." : ""}${r.plan.overCapacity ? " ⚠ Arrêt(s) reporté(s) faute de capacité : à traiter avant validation." : ""}`,
    };
  } catch (e) {
    if (e instanceof RouteLockedError) return fail(e.message);
    if (e instanceof Error) return fail(e.message);
    throw e;
  }
}

export async function reassignRoute(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const collectorId = String(fd.get("collectorId"));
  const route = await prisma.route.findUniqueOrThrow({ where: { id } });
  if (route.status !== "PLANIFIEE") return fail("Tournée déjà démarrée.");
  const clash = await prisma.route.findFirst({ where: { date: route.date, collectorId, NOT: { id } } });
  if (clash) return fail("Ce collecteur a déjà une tournée ce jour-là.");
  await prisma.route.update({ where: { id }, data: { collectorId } });
  await audit({ actorId: admin.id, action: "TOURNEE_REAFFECTEE", entity: "Route", entityId: id, payload: { collectorId } });
  revalidatePath("/admin/tournees");
  return { ok: true, message: "Collecteur modifié." };
}

export async function moveStopAction(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  try {
    await moveStop(String(fd.get("stopId")), fd.get("direction") === "up" ? "up" : "down", admin.id);
  } catch (e) {
    if (e instanceof PlanError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/tournees");
  return { ok: true, message: "Ordre modifié : validez à nouveau le plan." };
}

export async function cancelStopAction(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  try {
    const stopId = String(fd.get("stopId"));
    await cancelStop(stopId, admin.id);
    const stop = await prisma.pickupStop.findUnique({ where: { id: stopId }, include: { bakery: true } });
    if (stop?.bakery.email) {
      await queueEmail({
        kind: "route-change",
        to: stop.bakery.email,
        dedupeKey: `stop-cancel:${stopId}`,
        data: { title: "Votre passage de ce soir est annulé", message: `Nous ne pourrons pas passer chez « ${stop.bakery.name} » ce soir (capacité du véhicule). Gardez vos invendus : nous vous contactons pour convenir d’une solution.`, url: appUrl("/boulangerie") },
      });
    }
  } catch (e) {
    if (e instanceof PlanError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/tournees");
  return { ok: true, message: "Arrêt annulé." };
}

export async function validateRouteAction(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  try {
    await validateRoute(String(fd.get("id")), admin.id);
  } catch (e) {
    if (e instanceof PlanError) return fail(`Plan non validable : ${e.message}`);
    throw e;
  }
  revalidatePath("/admin/tournees");
  return { ok: true, message: "Plan validé." };
}

export async function applyCorrectionAction(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const quantities: Partial<Record<(typeof CATEGORIES)[number], number>> = {};
  for (const c of CATEGORIES) {
    const v = fd.get(`qty-${c}`);
    if (v !== null && String(v).trim() !== "") quantities[c] = Number(String(v).replace(",", "."));
  }
  try {
    const issueId = String(fd.get("id"));
    const done = await applyCorrection({ issueId, adminId: admin.id, quantities });
    const issue = await prisma.issue.findUnique({ where: { id: issueId }, include: { bakery: true } });
    if (issue?.bakery.email) {
      const detail = Object.entries(done.changes).map(([c, v]) => `${c} : ${v.from} → ${v.to}`).join(" ; ") || "Aucune quantité modifiée.";
      await queueEmail({ kind: "correction-applied", to: issue.bakery.email, dedupeKey: `correction:${issueId}`, data: { day: issue.date.toISOString().slice(0, 10), detail, url: appUrl("/boulangerie/historique") } });
    }
  } catch (e) {
    if (e instanceof DeclarationError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/signalements");
  revalidatePath("/admin/tournees");
  return { ok: true, message: "Correction appliquée : visible sur la fiche d'arrêt et dans le journal." };
}

// ---------- Affectation des destinations ----------

export async function saveAssignments(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const ids = fd.getAll("collectionId").map(String);
  const destinations = new Set((await prisma.destination.findMany({ select: { id: true } })).map((d) => d.id));
  let changed = 0;
  await prisma.$transaction(async (tx) => {
    for (const id of ids) {
      const dest = String(fd.get(`dest_${id}`) ?? "");
      const kgRaw = String(fd.get(`kg_${id}`) ?? "").replace(",", ".");
      const kg = Number(kgRaw);
      const c = await tx.collection.findUnique({ where: { id } });
      if (!c) continue;
      const destinationId = dest && destinations.has(dest) ? dest : null;
      const actualWeightKg = Number.isFinite(kg) && kg >= 0 && kgRaw !== "" ? Math.round(kg * 10) / 10 : c.actualWeightKg;
      if (destinationId === c.destinationId && actualWeightKg === c.actualWeightKg) continue;
      await tx.collection.update({ where: { id }, data: { destinationId, actualWeightKg } });
      await appendAudit(tx, {
        actorId: admin.id,
        action: "AFFECTATION_DESTINATION",
        entity: "Collection",
        entityId: id,
        payload: { destinationId, actualWeightKg, previous: { destinationId: c.destinationId, actualWeightKg: c.actualWeightKg } },
      });
      changed++;
    }
  });
  revalidatePath("/admin/affectation");
  return { ok: true, message: changed ? `${changed} ligne(s) mise(s) à jour.` : "Aucun changement." };
}

/** Pré-remplit les destinations manquantes d'un jour selon des règles simples */
export async function autoAssign(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const day = String(fd.get("day"));
  const [dests, rows] = await Promise.all([
    prisma.destination.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    prisma.collection.findMany({
      where: { destinationId: null, stop: { route: { date: dayToDate(day) } } },
      include: { stop: true },
    }),
  ]);
  const pick = (type: string, cat: string) => dests.find((d) => d.type === type && (d.acceptedCategories.length === 0 || d.acceptedCategories.includes(cat as (typeof CATEGORIES)[number])));
  let n = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of rows) {
      const order =
        r.stop.visualCheckOk === false
          ? ["METHANISATION"]
          : r.category === "PAIN"
            ? ["TRANSFORMATEUR", "ASSOCIATION", "METHANISATION"]
            : r.category === "AUTRE"
              ? ["METHANISATION"]
              : ["ASSOCIATION", "METHANISATION"];
      const d = order.map((t) => pick(t, r.category)).find(Boolean);
      if (!d) continue;
      await tx.collection.update({ where: { id: r.id }, data: { destinationId: d.id } });
      await appendAudit(tx, { actorId: admin.id, action: "AFFECTATION_DESTINATION", entity: "Collection", entityId: r.id, payload: { destinationId: d.id, auto: true } });
      n++;
    }
  });
  revalidatePath("/admin/affectation");
  return { ok: true, message: n ? `${n} collecte(s) affectée(s) automatiquement. Vérifiez puis ajustez si besoin.` : "Rien à affecter." };
}

// ---------- Signalements ----------

export async function resolveIssue(_p: FormResult | null, fd: FormData): Promise<FormResult> {
  const admin = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  const i = await prisma.issue.findUniqueOrThrow({ where: { id } });
  const status = i.status === "OUVERT" ? "RESOLU" : "OUVERT";
  await prisma.issue.update({ where: { id }, data: { status } });
  await audit({ actorId: admin.id, action: status === "RESOLU" ? "SIGNALEMENT_RESOLU" : "SIGNALEMENT_ROUVERT", entity: "Issue", entityId: id });
  revalidatePath("/admin/signalements");
  return { ok: true, message: status === "RESOLU" ? "Marqué comme résolu." : "Rouvert." };
}
