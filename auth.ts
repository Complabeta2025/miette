import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { clientIp, consume, isLimited, LIMITS } from "@/lib/rate-limit";

/** Trop d'échecs récents pour cette adresse e-mail ou cette IP : on refuse sans même vérifier le mot de passe */
export class TooManyAttempts extends CredentialsSignin {
  code = "trop_de_tentatives";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const ip = clientIp(request.headers);
        if ((await isLimited("login-email", parsed.data.email, LIMITS.loginEmail)) || (await isLimited("login-ip", ip, LIMITS.loginIp))) {
          throw new TooManyAttempts();
        }
        const fail = async () => {
          await Promise.all([consume("login-email", parsed.data.email, LIMITS.loginEmail), consume("login-ip", ip, LIMITS.loginIp)]);
          return null;
        };
        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
          include: { collector: true },
        });
        if (!user || !user.active) return fail();
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return fail();
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          bakeryId: user.bakeryId,
          collectorId: user.collector?.id ?? null,
        };
      },
    }),
  ],
});
