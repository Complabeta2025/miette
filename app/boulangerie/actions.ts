"use server";

import { basketsEnabled } from "@/lib/features";

import { forecastEnabled } from "@/lib/features";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { requireBakery } from "@/lib/session";
import { declarationSchema, issueSchema, productionSchema } from "@/lib/validation/declaration";
import { DeclarationError, saveDeclaration } from "@/lib/services/declarations";
import { savePhoto, UploadError } from "@/lib/storage";
import { dayToDate, parisDay } from "@/lib/domain/time";
import { ISSUE_TYPE_LABELS } from "@/lib/domain/types";
import { appUrl, queueEmail } from "@/lib/notifications";
import { addClosure, ClosureError, removeClosure } from "@/lib/services/closures";
import { z } from "zod";

export interface ActionResult {
  ok: boolean;
  message: string;
}

export async function submitDeclaration(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (basketsEnabled()) return { ok: false, message: "Publiez vos invendus dans Mes paniers." };
  const user = await requireBakery();
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return { ok: false, message: "Données invalides." };
  }
  const parsed = declarationSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Données invalides." };
  try {
    const photo = fd.get("photo");
    const photoUrl = parsed.data.nothing ? null : await savePhoto(photo instanceof File ? photo : null);
    await saveDeclaration({ bakeryId: user.bakeryId, userId: user.id, input: parsed.data, photoUrl });
  } catch (e) {
    if (e instanceof DeclarationError || e instanceof UploadError) return { ok: false, message: e.message };
    throw e;
  }
  revalidatePath("/boulangerie");
  return {
    ok: true,
    message: parsed.data.nothing ? "C'est noté : rien à collecter aujourd'hui. Merci !" : "Déclaration envoyée. Merci !",
  };
}

export async function reportIssue(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireBakery();
  const parsed = issueSchema.safeParse({ type: fd.get("type"), message: fd.get("message") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Données invalides." };
  const bakery = await prisma.bakery.findUniqueOrThrow({ where: { id: user.bakeryId } });
  const issue = await prisma.$transaction(async (tx) => {
    const i = await tx.issue.create({
      data: { bakeryId: user.bakeryId, date: dayToDate(parisDay()), type: parsed.data.type, message: parsed.data.message },
    });
    await appendAudit(tx, { actorId: user.id, action: "SIGNALEMENT", entity: "Issue", entityId: i.id, payload: { type: i.type } });
    return i;
  });
  const admins = await prisma.user.findMany({ where: { role: "ADMIN", active: true }, select: { email: true } });
  await Promise.all(
    admins.map((a) =>
      queueEmail({
        kind: "issue-admin",
        to: a.email,
        dedupeKey: `issue:${issue.id}`,
        data: { bakeryName: bakery.name, type: ISSUE_TYPE_LABELS[issue.type], message: issue.message, url: appUrl("/admin/signalements") },
      }),
    ),
  );
  revalidatePath("/boulangerie/signaler");
  return { ok: true, message: "Signalement envoyé. Nous revenons vers vous rapidement." };
}

export async function setProduction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireBakery();
  if (!forecastEnabled()) return { ok: false, message: "Fonction indisponible pour le pilote." };
  const raw = String(fd.get("avgDailyProductionKg") ?? "").replace(",", ".").trim();
  const parsed = productionSchema.safeParse({ avgDailyProductionKg: raw === "" ? null : Number(raw) });
  if (!parsed.success) return { ok: false, message: "Valeur invalide." };
  await prisma.bakery.update({ where: { id: user.bakeryId }, data: parsed.data });
  revalidatePath("/boulangerie/historique");
  return { ok: true, message: "Production moyenne enregistrée." };
}

const closureSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  reason: z.string().trim().max(200).transform((v) => v || null),
});

export async function addClosureAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireBakery();
  const parsed = closureSchema.safeParse({ day: fd.get("day"), reason: String(fd.get("reason") ?? "") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Données invalides." };
  try {
    await addClosure({ bakeryId: user.bakeryId, day: parsed.data.day, reason: parsed.data.reason, userId: user.id });
  } catch (e) {
    if (e instanceof ClosureError) return { ok: false, message: e.message };
    throw e;
  }
  revalidatePath("/boulangerie/fermetures");
  revalidatePath("/boulangerie");
  return { ok: true, message: "Fermeture enregistrée : pas de rappel ni de passage ce jour-là." };
}

export async function removeClosureAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireBakery();
  try {
    await removeClosure({ bakeryId: user.bakeryId, closureId: String(fd.get("id") ?? ""), userId: user.id });
  } catch (e) {
    if (e instanceof ClosureError) return { ok: false, message: e.message };
    throw e;
  }
  revalidatePath("/boulangerie/fermetures");
  return { ok: true, message: "Fermeture annulée." };
}
