import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ROLE_HOME } from "@/lib/auth-rules";
import { EXPIRED_SESSION_URL, sessionIsAlive } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { PRODUCT_VISUALS } from "@/lib/products";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/brand/logo";
import { PlateCarousel } from "@/components/brand/plate-carousel";
import { ClearPageCache } from "@/components/pwa";

export const metadata = { title: "Connexion" };

const SLIDES = [
  { image: PRODUCT_VISUALS.PAIN.image, bold: "Pain", light: "de la veille" },
  { image: PRODUCT_VISUALS.VIENNOISERIE.image, bold: "Croissants", light: "du matin" },
  { image: PRODUCT_VISUALS.PATISSERIE.image, bold: "Tartes", light: "du jour" },
  { image: PRODUCT_VISUALS.AUTRE.image, bold: "Quiches", light: "et sandwichs" },
];

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    // Compte encore valide : on va à son espace ; sinon on ferme la session périmée
    redirect((await sessionIsAlive(session.user.id)) ? ROLE_HOME[session.user.role] : EXPIRED_SESSION_URL);
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col overflow-hidden px-6 pb-10 pt-6">
      <ClearPageCache />
      <Logo />
      <div className="relative mt-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{BRAND.tagline}</p>
        <PlateCarousel slides={SLIDES} className="mt-2 h-[240px]" />
      </div>
      <h1 className="mt-8 text-[28px] font-light leading-[1.15] text-ink">
        Bonjour,
        <br />
        <span className="font-extrabold">qu’est-ce qui reste au fournil&nbsp;?</span>
      </h1>
      <p className="mb-8 mt-3 text-sm leading-relaxed text-soft">
        Déclarez vos invendus du soir en quelques secondes. Ils trouveront une seconde vie.
      </p>
      <LoginForm />
      <div className="mt-6 flex items-center justify-between text-sm">
        <Link href="/mot-de-passe-oublie" className="text-soft underline-offset-4 hover:text-ink hover:underline">
          Mot de passe oublié&nbsp;?
        </Link>
        <Link href="/inscription" className="font-semibold text-ink underline underline-offset-4">
          Créer un compte
        </Link>
      </div>
    </main>
  );
}
