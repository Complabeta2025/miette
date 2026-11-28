import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { LEGAL_VERSION } from "@/lib/legal";
import { ROLE_HOME } from "@/lib/auth-rules";
import { Logo } from "@/components/brand/logo";
import { LegalFooter } from "@/components/legal/legal-footer";
import { TermsForm } from "./terms-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conditions d’utilisation" };

export default async function AcceptTermsPage() {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { termsVersion: true, active: true } });
  if (!user?.active) redirect("/api/session-expiree");
  if (user.termsVersion === LEGAL_VERSION) redirect(ROLE_HOME[session.user.role]);
  return (
    <div className="min-h-dvh bg-white">
      <main id="contenu" className="mx-auto max-w-md px-6 py-10">
        <Logo />
        <h1 className="mt-10 text-2xl font-semibold tracking-tight">Conditions d’utilisation</h1>
        <p className="mt-3 text-sm leading-relaxed text-soft">
          Pour continuer, merci de lire et d’accepter les conditions générales d’utilisation de Loopain.
          {user.termsVersion ? " Elles ont été mises à jour depuis votre dernière connexion." : ""}
        </p>
        <TermsForm />
        <p className="mt-6 text-xs text-mute">
          Cette acceptation est distincte de vos choix concernant les cookies : Loopain n’utilise que des cookies strictement nécessaires.
        </p>
      </main>
      <LegalFooter />
    </div>
  );
}
