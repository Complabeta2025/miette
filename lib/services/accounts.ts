import { LEGAL_VERSION } from "@/lib/legal";
import "server-only";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { BRAND } from "@/lib/brand";
import { geocode } from "@/lib/geocode";
import { appUrl, queueEmail } from "@/lib/notifications";
import { hashToken, isTokenUsable, newResetToken, RESET_MAX_PER_HOUR, RESET_TOKEN_TTL_MINUTES } from "@/lib/domain/tokens";
import { getSettings } from "./settings";

export class AccountError extends Error {}

// ---------- Mot de passe oublié ----------

/**
 * Envoie un lien de réinitialisation si le compte existe et est actif.
 * Ne révèle jamais si l'adresse est connue (même réponse dans tous les cas).
 */
export async function requestPasswordReset(email: string, now = new Date()): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active) return;
  const recent = await prisma.passwordResetToken.count({
    where: { userId: user.id, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  if (recent >= RESET_MAX_PER_HOUR) return; // limite anti-abus, silencieuse
  const { token, hash } = newResetToken();
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hash, expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000) },
    });
    await appendAudit(tx, { actorId: user.id, action: "REINITIALISATION_DEMANDEE", entity: "User", entityId: user.id });
  });
  await queueEmail({ kind: "password-reset", to: user.email, dedupeKey: `reset:${hash}`, data: { url: appUrl(`/reinitialiser?token=${token}`) } });
}

/** Vérifie qu'un lien de réinitialisation est encore valable (pour l'affichage de la page) */
export async function resetTokenIsValid(token: string): Promise<boolean> {
  const t = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  return !!t && isTokenUsable(t);
}

/** Change le mot de passe avec un jeton valide ; le jeton (et les autres en cours) deviennent inutilisables */
export async function resetPassword(token: string, password: string, now = new Date()): Promise<void> {
  const t = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!t || !isTokenUsable(t, now) || !t.user.active) {
    throw new AccountError("Ce lien n'est plus valable. Faites une nouvelle demande de réinitialisation.");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: t.userId }, data: { passwordHash } });
    await tx.passwordResetToken.updateMany({ where: { userId: t.userId, usedAt: null }, data: { usedAt: now } });
    await appendAudit(tx, { actorId: t.userId, action: "MOT_DE_PASSE_REINITIALISE", entity: "User", entityId: t.userId });
  });
}

// ---------- Inscription d'une boulangerie ----------

export interface SignupInput {
  bakeryName: string;
  address: string;
  postalCode: string;
  city: string;
  contactName: string;
  phone: string | null;
  email: string;
  password: string;
}

/**
 * Crée une boulangerie et son compte, inactifs jusqu'à validation par l'admin
 * (qui vérifie l'adresse et le créneau de passage avant d'ajouter la boulangerie aux tournées).
 */
export async function signupBakery(input: SignupInput): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new AccountError("Un compte existe déjà avec cette adresse e-mail. Utilisez « Mot de passe oublié » si besoin.");

  const [settings, place] = await Promise.all([
    getSettings(),
    geocode(`${input.address} ${input.postalCode} ${input.city}`),
  ]);
  const passwordHash = await bcrypt.hash(input.password, 10);

  let createdBakeryId = "";
  try {
    await prisma.$transaction(async (tx) => {
      const bakery = await tx.bakery.create({
        data: {
          name: input.bakeryName,
          address: input.address,
          postalCode: input.postalCode,
          city: input.city,
          contactName: input.contactName,
          phone: input.phone,
          email: input.email,
          // Sans géocodage, position provisoire au dépôt : l'admin la corrige à la validation
          lat: place?.lat ?? settings.depotLat,
          lng: place?.lng ?? settings.depotLng,
          active: false,
          pendingApproval: true,
        },
      });
      createdBakeryId = bakery.id;
      const user = await tx.user.create({
        data: { email: input.email, name: input.contactName, role: "BAKERY", bakeryId: bakery.id, passwordHash, active: false, termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() },
      });
      await appendAudit(tx, {
        actorId: user.id,
        action: "INSCRIPTION_DEMANDEE",
        entity: "Bakery",
        entityId: bakery.id,
        payload: { name: bakery.name, postalCode: bakery.postalCode, geocoded: !!place, termsVersion: LEGAL_VERSION },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AccountError("Un compte existe déjà avec cette adresse e-mail.");
    }
    throw e;
  }

  const admins = await prisma.user.findMany({ where: { role: "ADMIN", active: true }, select: { email: true } });
  const key = `signup:${createdBakeryId}`;
  await Promise.all([
    queueEmail({ kind: "signup-received", to: input.email, dedupeKey: key, data: { contactName: input.contactName, bakeryName: input.bakeryName } }),
    ...admins.map((a) =>
      queueEmail({
        kind: "signup-admin",
        to: a.email,
        dedupeKey: key,
        data: { bakeryName: input.bakeryName, postalCode: input.postalCode, city: input.city, contactName: input.contactName, email: input.email, phone: input.phone ?? "", url: appUrl("/admin/boulangeries") },
      }),
    ),
  ]);
}
