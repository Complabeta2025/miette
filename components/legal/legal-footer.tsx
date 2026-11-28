import { legalPagesVisible } from "@/lib/legal";

const LINKS = [
  ["/mentions-legales", "Mentions légales"],
  ["/cgu", "CGU"],
  ["/confidentialite", "Confidentialité"],
  ["/cookies", "Cookies et stockage local"],
  ["/contact", "Contact"],
] as const;

/** Pied de page : liens vers les pages légales (masqués tant que les pages ne sont pas publiables) */
export function LegalFooter({ className = "" }: { className?: string }) {
  if (!legalPagesVisible()) return null;
  return (
    <footer className={`border-t border-line px-6 py-6 text-xs text-mute ${className}`}>
      <nav aria-label="Informations légales" className="mx-auto flex max-w-[1480px] flex-wrap gap-x-5 gap-y-2">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href} className="underline-offset-4 hover:text-ink hover:underline">{label}</a>
        ))}
      </nav>
    </footer>
  );
}
