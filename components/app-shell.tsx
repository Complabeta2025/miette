import Link from "next/link";
import { signOut } from "@/auth";
import { LogOut } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
}

/** En-tête commun avec navigation et déconnexion */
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
  return (
    <div className="min-h-dvh">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">
        Aller au contenu
      </a>
      <header className="sticky top-0 z-[1000] border-b border-brand-700 bg-brand-600 text-white">
        <div className={`mx-auto flex items-center justify-between gap-2 px-4 py-2 ${wide ? "max-w-7xl" : "max-w-2xl"}`}>
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold leading-tight">{title}</p>
            {subtitle && <p className="truncate text-sm text-brand-100">{subtitle}</p>}
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/connexion" });
            }}
          >
            <button type="submit" className="flex h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold hover:bg-brand-700" aria-label="Se déconnecter">
              <LogOut className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </form>
        </div>
        <nav aria-label="Navigation principale" className={`mx-auto flex gap-1 overflow-x-auto px-2 pb-1 ${wide ? "max-w-7xl" : "max-w-2xl"}`}>
          {nav.map((n) =>
            plainLinks ? (
              <a key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold hover:bg-brand-700">
                {n.label}
              </a>
            ) : (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold hover:bg-brand-700">
                {n.label}
              </Link>
            ),
          )}
        </nav>
      </header>
      <main id="contenu" className={`mx-auto px-4 py-4 ${wide ? "max-w-7xl" : "max-w-2xl"}`}>
        {children}
      </main>
    </div>
  );
}
