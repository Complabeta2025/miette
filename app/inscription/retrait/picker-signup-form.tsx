"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Label, LineInput } from "@/components/ui/input";
import { SubmitPill } from "@/components/submit-pill";
import { signupPickerAction } from "./actions";

type Result = { ok: boolean; message: string } | null;

/** Création de compte pour réserver : mêmes champs soulignés et bouton d'envoi arrondi que l'inscription d'une boulangerie */
export function PickerSignupForm() {
  const [state, action, pending] = useActionState<Result, FormData>(signupPickerAction, null);
  const [show, setShow] = useState(false);
  if (state?.ok) {
    return (
      <div className="space-y-5">
        <Alert variant="success">{state.message}</Alert>
        <Link href="/connexion" className={buttonVariants({ size: "xl", className: "w-full" })}>Me connecter</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-5">
        <legend className="mb-3 text-sm font-semibold text-ink">Vous</legend>
        <div>
          <Label htmlFor="name">Votre nom</Label>
          <LineInput id="name" name="name" autoComplete="name" minLength={2} maxLength={100} required />
        </div>
        <div>
          <Label htmlFor="email">E-mail</Label>
          <LineInput id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <Label htmlFor="password">Mot de passe (12 caractères minimum)</Label>
          <div className="relative">
            <LineInput id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={72} required className="pr-20" />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-0 top-1/2 -translate-y-1/2 text-xs font-medium text-mute hover:text-ink">
              {show ? "Masquer" : "Afficher"}
            </button>
          </div>
        </div>
      </fieldset>
      <label className="flex items-start gap-3 text-xs leading-relaxed text-soft">
        <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-ink)]" />
        <span>
          J’ai lu et j’accepte les <Link href="/cgu" className="font-semibold text-ink underline">conditions générales d’utilisation</Link>. Mes informations servent uniquement à réserver et retirer des paniers :
          voir la <Link href="/confidentialite" className="font-semibold text-ink underline">politique de confidentialité</Link>.
        </span>
      </label>
      {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
      <SubmitPill pending={pending} label="Créer mon compte" pendingLabel="Envoi…" />
    </form>
  );
}
