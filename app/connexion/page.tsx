import Link from "next/link";
import { redirect } from "next/navigation";
import { basketsEnabled } from "@/lib/features";
import { auth } from "@/auth";
import { ROLE_HOME } from "@/lib/auth-rules";
import { EXPIRED_SESSION_URL, sessionIsAlive } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { PRODUCT_VISUALS } from "@/lib/products";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/brand/logo";
import { PlateCarousel } from "@/components/brand/plate-carousel";
import { ClearPageCache } from "@/components/pwa";
import { buttonVariants } from "@/components/ui/button";
import { LegalFooter } from "@/components/legal/legal-footer";

export const metadata = { title: "Connexion" };

const STEPS = [
  { title: "Vous déclarez avant 17 h", text: "Chaque jour, la boulangerie indique ses invendus en quelques secondes : pain, viennoiseries, pâtisseries… ou « rien à remettre aujourd’hui »." },
  { title: "Un collecteur passe entre 17 h 30 et 19 h 30", text: "La tournée se fait à vélo-cargo dans le 11e arrondissement de Paris et alentours. Chaque lot est pesé, avec contrôle de l’état et de la température." },
  { title: "Chaque collecte est tracée", text: "Don ou vente à prix réduit réglée en espèces, avec l’historique des poids, des motifs et des montants. Les horaires exacts de votre boutique sont affichés dans votre espace." },
] as const;

const BASKET_STEPS = [
  { title: "La boulangerie publie un panier", text: "Chaque jour, elle indique le contenu de son panier d’invendus, sa quantité, son prix (ou la gratuité) et son créneau de retrait." },
  { title: "Vous réservez le panier de votre choix", text: "Un compte suffit, que vous soyez voisin à pied, cycliste ou livreur. Le premier à réserver a l’exclusivité du panier ; vous pouvez annuler avant la fin du créneau." },
  { title: "Vous le récupérez avec votre code", text: "Retrouvez votre panier et son code dans « Mes retraits », puis présentez-le en boutique : la boulangerie confirme la remise." },
] as const;

const SLIDES = [
  { image: PRODUCT_VISUALS.PAIN.image, bold: "Pain", light: "de la veille" },
  { image: PRODUCT_VISUALS.VIENNOISERIE.image, bold: "Croissants", light: "du matin" },
  { image: PRODUCT_VISUALS.PATISSERIE.image, bold: "Tartes", light: "du jour" },
  { image: PRODUCT_VISUALS.AUTRE.image, bold: "Quiches", light: "et sandwichs" },
];

export default async function LoginPage() {
  const openPickup = basketsEnabled();
  const session = await auth();
  if (session?.user) {
    // Compte encore valide : on va à son espace ; sinon on ferme la session périmée
    redirect((await sessionIsAlive(session.user.id)) ? ROLE_HOME[session.user.role] : EXPIRED_SESSION_URL);
  }
  return (
    <main className="mx-auto min-h-dvh max-w-md overflow-hidden px-6 pb-10 pt-6 lg:grid lg:max-w-none lg:grid-cols-2 lg:gap-0 lg:p-0">
      <ClearPageCache />
      {/* Présentation */}
      <div className="lg:flex lg:flex-col lg:justify-between lg:bg-stone-50 lg:px-16 lg:py-12 xl:px-24">
        <Logo />
        <div className="relative mt-10 lg:mt-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{BRAND.tagline}</p>
          <PlateCarousel slides={SLIDES} className="mt-2 h-[240px] lg:mt-6 lg:h-[420px] xl:h-[500px]" />
        </div>
        <div>
          <h1 className="mt-8 text-[28px] font-light leading-[1.15] text-ink lg:mt-0 lg:text-5xl xl:text-6xl">
            Bonjour,
            <br />
            <span className="font-extrabold">qu’est-ce qui reste au fournil&nbsp;?</span>
          </h1>
          <p className="mb-8 mt-3 text-sm leading-relaxed text-soft lg:mb-0 lg:mt-5 lg:max-w-xl lg:text-base">
            {openPickup ? "La boulangerie publie ses invendus. Réservez un panier et récupérez-le en boutique pendant le créneau indiqué." : <>Déclarez vos invendus avant 17&nbsp;h. {BRAND.name} les récupère entre 17&nbsp;h&nbsp;30 et 19&nbsp;h&nbsp;30, à Paris 11<sup>e</sup> et alentours.</>}
          </p>
        </div>
      </div>

      {/* Connexion */}
      <div className="lg:flex lg:flex-col lg:justify-center lg:overflow-y-auto lg:px-16 lg:py-12 xl:px-28">
        <div className="lg:mx-auto lg:w-full lg:max-w-md">
          <h2 className="mb-6 hidden text-2xl font-bold text-ink lg:block">Connexion</h2>
          <LoginForm />
          <div className="mt-6 flex items-center justify-between text-sm">
            <Link href="/mot-de-passe-oublie" className="text-soft underline-offset-4 hover:text-ink hover:underline">
              Mot de passe oublié&nbsp;?
            </Link>
            <Link href="/inscription" className="font-semibold text-ink underline underline-offset-4">
              {openPickup ? "Inscrire ma boulangerie" : "Rejoindre le pilote"}
            </Link>
          </div>

          {openPickup && (
            <Link href="/inscription/retrait" className={buttonVariants({ variant: "outline", size: "lg", className: "mt-5 w-full" })}>
              Créer un compte pour réserver un panier
            </Link>
          )}

          <section aria-labelledby="ce-que-nous-faisons" className="mt-14 border-t border-line pt-8">
            <h2 id="ce-que-nous-faisons" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">
              Ce que nous faisons
            </h2>
            <ol className="mt-5 space-y-5">
              {(openPickup ? BASKET_STEPS : STEPS).map((st, i) => (
                <li key={st.title} className="flex gap-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-chip text-xs font-bold text-chip-ink" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="text-sm leading-relaxed text-soft">
                    <b className="block font-semibold text-ink">{st.title}</b>
                    {st.text}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-6 rounded-2xl bg-stone-100 px-4 py-3 text-xs leading-relaxed text-soft">
              {openPickup ? (
                <>Inscription gratuite pour les boulangeries, après validation de l’adresse. Les paniers payants se règlent <b className="font-semibold text-ink">en espèces</b> à la boulangerie, au moment du retrait.</>
              ) : (
                <>Pilote gratuit pour les boulangeries, sur demande et après validation de l’adresse. Les ventes se règlent <b className="font-semibold text-ink">en espèces</b>, en main propre, au moment de l’enlèvement.</>
              )}
            </p>
          </section>
          <LegalFooter className="-mx-6 mt-10 lg:mx-0 lg:px-0" />
        </div>
      </div>
    </main>
  );
}
