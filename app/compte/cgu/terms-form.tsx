"use client";

import { useActionState } from "react";
import { acceptTermsAction } from "../actions";
import { Alert } from "@/components/ui/alert";
import { SubmitPill } from "@/components/submit-pill";

export function TermsForm() {
  const [state, action, pending] = useActionState(acceptTermsAction, null);
  return (
    <form action={action} className="mt-6 space-y-5">
      <label className="flex items-start gap-3 text-sm leading-relaxed text-soft">
        <input type="checkbox" name="terms" required className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]" />
        <span>
          J’ai lu et j’accepte les <a href="/cgu" target="_blank" rel="noopener" className="font-semibold text-ink underline">conditions générales d’utilisation</a>{" "}
          et pris connaissance de la <a href="/confidentialite" target="_blank" rel="noopener" className="font-semibold text-ink underline">politique de confidentialité</a>.
        </span>
      </label>
      {state && <Alert variant="danger">{state}</Alert>}
      <SubmitPill pending={pending} label="Accepter et continuer" pendingLabel="Enregistrement…" />
    </form>
  );
}
