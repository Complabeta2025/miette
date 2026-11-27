import type { NextAuthConfig } from "next-auth";
import { canAccess, rolesFor, ROLE_HOME, type AppRole } from "@/lib/auth-rules";

/** Configuration compatible Edge (utilisée par le middleware), sans accès BDD */
export const authConfig = {
  pages: { signIn: "/connexion" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const roles = rolesFor(pathname);
      if (!roles) return true;
      const role = auth?.user?.role as AppRole | undefined;
      if (!role) return false; // → redirection vers /connexion
      if (canAccess(pathname, role)) return true;
      return Response.redirect(new URL(ROLE_HOME[role], request.nextUrl));
    },
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.bakeryId = user.bakeryId ?? null;
        token.collectorId = user.collectorId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      session.user.role = token.role as AppRole;
      session.user.bakeryId = (token.bakeryId as string | null) ?? null;
      session.user.collectorId = (token.collectorId as string | null) ?? null;
      return session;
    },
  },
} satisfies NextAuthConfig;
