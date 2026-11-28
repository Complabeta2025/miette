import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { LegalFooter } from "@/components/legal/legal-footer";
import { appEnv, legalIsDraft, legalLabel, legalMissing, legalPagesVisible, legalValue, LEGAL_VERSION, type LegalKey } from "@/lib/legal";

/** Valeur légale, ou repère visible « À valider » tant que l'information manque (jamais en production) */
export function L({ k }: { k: LegalKey }) {
  const v = legalValue(k);
  if (v) return <>{v}</>;
  return <mark className="rounded bg-amber-100 px-1 text-amber-950">À valider : {legalLabel(k)}</mark>;
}

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  if (!legalPagesVisible()) notFound();
  const draft = legalIsDraft();
  return (
    <div className="min-h-dvh bg-white">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-6">
        <Logo />
        <a href="/connexion" className="text-sm font-semibold text-ink underline underline-offset-4">Retour</a>
      </header>
      <main id="contenu" className="mx-auto max-w-3xl px-6 pb-16 pt-8">
        {draft && (
          <p role="note" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Brouillon ({appEnv()}) :</strong> ce texte décrit le fonctionnement réel mais n’est pas validé. {legalMissing().length} information(s) restent « À valider » avant publication.
          </p>
        )}
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-xs text-mute">Version {LEGAL_VERSION}</p>
        <div className="legal mt-8 space-y-4 text-[15px] leading-relaxed text-soft [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_a]:font-semibold [&_a]:text-ink [&_a]:underline [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_td]:border-t [&_td]:border-line [&_td]:py-2 [&_td]:pr-3 [&_th]:py-2 [&_th]:pr-3 [&_th]:text-ink">
          {children}
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}
