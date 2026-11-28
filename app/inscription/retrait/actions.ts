"use server";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAudit } from "@/lib/audit";
import { basketsEnabled } from "@/lib/features";
import { LEGAL_VERSION } from "@/lib/legal";
import { clientIp, consume, LIMITS } from "@/lib/rate-limit";

const signup = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
  terms: z.literal("on"),
});

export async function signupPickerAction(_prev: unknown, form: FormData) {
  if (!basketsEnabled()) notFound();
  if (!(await consume("signup-picker-ip", clientIp(await headers()), LIMITS.signupIp))) {
    return { ok: false, message: "Trop de demandes. Réessayez dans un moment." };
  }
  const parsed = signup.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Vérifiez votre nom, votre e-mail, le mot de passe et l’acceptation des CGU." };
  const { name, email, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, passwordHash, role: "PICKER", termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() },
      });
      await appendAudit(tx, { actorId: user.id, action: "INSCRIPTION_RETRAIT", entity: "User", entityId: user.id, payload: { version: LEGAL_VERSION } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, message: "Impossible de créer ce compte. Essayez de vous connecter ou de réinitialiser votre mot de passe." };
    }
    throw error;
  }
  return { ok: true, message: "Votre compte est créé. Vous pouvez vous connecter." };
}
