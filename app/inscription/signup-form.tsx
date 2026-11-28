"use client";

import { useActionState, useState } from "react";
import { signupAction, type PublicResult } from "../compte/actions";
import { Label, LineInput } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { SubmitPill } from "@/components/submit-pill";

function Field({ id, label, ...rest }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <LineInput id={id} name={id} {...rest} />
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<PublicResult | null, FormData>(signupAction, null);
  const [show, setShow] = useState(false);
  if (state?.ok) return <Alert variant="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-5">
        <legend className="mb-3 text-sm font-semibold text-ink">Votre boulangerie</legend>
        <Field id="bakeryName" label="Nom de la boulangerie" autoComplete="organization" required />
        <Field id="address" label="Adresse" autoComplete="street-address" required />
        <div className="grid grid-cols-[110px_1fr] gap-5">
          <Field id="postalCode" label="Code postal" inputMode="numeric" autoComplete="postal-code" pattern="\d{5}" maxLength={5} required />
          <Field id="city" label="Ville" autoComplete="address-level2" defaultValue="Paris" required />
        </div>
      </fieldset>
      <fieldset className="space-y-5">
        <legend className="mb-3 text-sm font-semibold text-ink">Vous</legend>
        <Field id="contactName" label="Prénom et nom" autoComplete="name" required />
        <Field id="phone" label="Téléphone (facultatif)" type="tel" autoComplete="tel" />
        <Field id="email" label="Email" type="email" autoComplete="email" required />
        <div>
          <Label htmlFor="password">Mot de passe</Label>
          <div className="relative">
            <LineInput id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required className="pr-20" />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-0 top-1/2 -translate-y-1/2 text-xs font-medium text-mute hover:text-ink">
              {show ? "Masquer" : "Afficher"}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-mute">8 caractères minimum.</p>
        </div>
      </fieldset>
      <label className="flex items-start gap-3 text-xs leading-relaxed text-soft">
        <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-ink)]" />
        <span>
          J’ai lu et j’accepte les <a href="/cgu" className="font-semibold text-ink underline">conditions générales d’utilisation</a>. Mes informations servent uniquement à organiser la collecte :
          voir la <a href="/confidentialite" className="font-semibold text-ink underline">politique de confidentialité</a>.
        </span>
      </label>
      {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
      <SubmitPill pending={pending} label="Créer mon compte" pendingLabel="Envoi…" />
    </form>
  );
}
