"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { LEGAL_VERSION } from "@/lib/legal";
import { ROLE_HOME } from "@/lib/auth-rules";
import { forgotSchema, resetSchema, signupSchema } from "@/lib/validation/declaration";
import { clientIp, consume, LIMITS } from "@/lib/rate-limit";
import { AccountError, requestPasswordReset, resetPassword, signupBakery } from "@/lib/services/accounts";

export interface PublicResult {
  ok: boolean;
  message: string;
}

const TOO_MANY: PublicResult = { ok: false, message: "Trop de demandes. Réessayez dans un moment." };
const allowed = async (scope: string, limit: (typeof LIMITS)[keyof typeof LIMITS]) => consume(scope, clientIp(await headers()), limit);

const firstIssue = (e: { issues: { message: string }[] }): PublicResult => ({ ok: false, message: e.issues[0]?.message ?? "Données invalides." });

export async function forgotAction(_p: PublicResult | null, fd: FormData): Promise<PublicResult> {
  if (!(await allowed("forgot-ip", LIMITS.forgotIp))) return TOO_MANY;
  const parsed = forgotSchema.safeParse({ email: fd.get("email") });
  if (!parsed.success) return firstIssue(parsed.error);
  await requestPasswordReset(parsed.data.email);
  return {
    ok: true,
    message: "Si un compte existe avec cette adresse, vous allez recevoir un e-mail avec un lien pour choisir un nouveau mot de passe (valable 1 heure).",
  };
}

export async function resetAction(_p: PublicResult | null, fd: FormData): Promise<PublicResult> {
  if (!(await allowed("reset-ip", LIMITS.resetIp))) return TOO_MANY;
  const parsed = resetSchema.safeParse({ token: fd.get("token"), password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    await resetPassword(parsed.data.token, parsed.data.password);
  } catch (e) {
    if (e instanceof AccountError) return { ok: false, message: e.message };
    throw e;
  }
  return { ok: true, message: "Votre mot de passe a été changé. Vous pouvez vous connecter." };
}

export async function signupAction(_p: PublicResult | null, fd: FormData): Promise<PublicResult> {
  if (!(await allowed("signup-ip", LIMITS.signupIp))) return TOO_MANY;
  const parsed = signupSchema.safeParse({
    bakeryName: fd.get("bakeryName"),
    address: fd.get("address"),
    postalCode: fd.get("postalCode"),
    city: fd.get("city"),
    contactName: fd.get("contactName"),
    phone: fd.get("phone") ?? undefined,
    email: fd.get("email"),
    password: fd.get("password"),
    terms: fd.get("terms") ?? undefined,
  });
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const { terms: _terms, ...input } = parsed.data;
    void _terms;
    await signupBakery(input);
  } catch (e) {
    if (e instanceof AccountError) return { ok: false, message: e.message };
    throw e;
  }
  return {
    ok: true,
    message: "Merci ! Votre demande est enregistrée. Nous vérifions votre adresse et votre créneau de passage, puis nous activons votre compte. Vous recevrez un e-mail de confirmation.",
  };
}

/** Enregistre l'acceptation de la version courante des CGU (version + date), puis renvoie vers l'espace du rôle */
export async function acceptTermsAction(_p: string | null, fd: FormData): Promise<string | null> {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  if (fd.get("terms") !== "on") return "Cochez la case pour accepter les conditions d’utilisation.";
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: session.user.id }, data: { termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() } });
    await appendAudit(tx, { actorId: session.user.id, action: "CGU_ACCEPTEES", entity: "User", entityId: session.user.id, payload: { version: LEGAL_VERSION } });
  });
  redirect(ROLE_HOME[session.user.role]);
}
