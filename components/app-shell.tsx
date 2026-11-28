import { signOut } from "@/auth";
import { Logo } from "@/components/brand/logo";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { cn } from "@/lib/utils";
import { LegalFooter } from "@/components/legal/legal-footer";

export type { NavItem };

/** En-tête commun : logo, contexte, navigation et déconnexion */
export function AppShell({
  title,
  subtitle,
  nav,
  wide = false,
  plainLinks = false,
  children,
}: {
  title: string;
  subtitle?: string;
  nav: NavItem[];
  wide?: boolean;
  /** Liens HTML classiques (navigation complète) : nécessaire pour le mode hors ligne */
  plainLinks?: boolean;
  children: React.ReactNode;
}) {
  // Téléphone : colonne étroite ; ordinateur : toute la largeur de l'écran (avec de belles marges)
  const width = wide ? "max-w-[1680px]" : "max-w-[1480px]";
  return (
    <div className="min-h-dvh bg-white">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Aller au contenu
      </a>
      <header className="sticky top-0 z-[1000] border-b border-line bg-white/90 backdrop-blur-md">
        <div className={cn("mx-auto flex items-center justify-between gap-3 px-5 pt-5 sm:px-8 lg:px-12", width)}>
          <div className="flex min-w-0 items-baseline gap-3">
            <Logo />
            <p className="hidden truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-mute sm:block">
              {title}
              {subtitle && <span className="font-medium normal-case tracking-normal"> · {subtitle}</span>}
            </p>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/connexion" });
            }}
          >
            <button type="submit" className="rounded-full px-3 py-1.5 text-sm font-medium text-soft transition-colors hover:bg-stone-100 hover:text-ink" aria-label="Se déconnecter">
              Déconnexion
            </button>
          </form>
        </div>
        <p className={cn("mx-auto truncate px-5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute sm:hidden", width)}>
          {title}
          {subtitle && <span className="font-medium normal-case tracking-normal"> · {subtitle}</span>}
        </p>
        <nav aria-label="Navigation principale" className={cn("mx-auto flex gap-4 overflow-x-auto px-5 pt-3 sm:gap-6 sm:px-8 lg:px-12", width)}>
          <NavLinks items={nav} plain={plainLinks} root={nav[0]?.href ?? "/"} />
        </nav>
      </header>
      <main id="contenu" className={cn("mx-auto px-5 py-6 sm:px-8 lg:px-12 lg:py-10", width)}>
        {children}
      </main>
      <LegalFooter className="mt-8" />
    </div>
  );
}
