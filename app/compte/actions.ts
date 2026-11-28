"use server";

import { forgotSchema, resetSchema, signupSchema } from "@/lib/validation/declaration";
import { AccountError, requestPasswordReset, resetPassword, signupBakery } from "@/lib/services/accounts";

export interface PublicResult {
  ok: boolean;
  message: string;
}

const firstIssue = (e: { issues: { message: string }[] }): PublicResult => ({ ok: false, message: e.issues[0]?.message ?? "Données invalides." });

export async function forgotAction(_p: PublicResult | null, fd: FormData): Promise<PublicResult> {
  const parsed = forgotSchema.safeParse({ email: fd.get("email") });
  if (!parsed.success) return firstIssue(parsed.error);
  await requestPasswordReset(parsed.data.email);
  return {
    ok: true,
    message: "Si un compte existe avec cette adresse, vous allez recevoir un e-mail avec un lien pour choisir un nouveau mot de passe (valable 1 heure).",
  };
}

export async function resetAction(_p: PublicResult | null, fd: FormData): Promise<PublicResult> {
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
  const parsed = signupSchema.safeParse({
    bakeryName: fd.get("bakeryName"),
    address: fd.get("address"),
    postalCode: fd.get("postalCode"),
    city: fd.get("city"),
    contactName: fd.get("contactName"),
    phone: fd.get("phone") ?? undefined,
    email: fd.get("email"),
    password: fd.get("password"),
    consent: fd.get("consent") ?? undefined,
  });
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const { consent: _consent, ...input } = parsed.data;
    void _consent;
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
