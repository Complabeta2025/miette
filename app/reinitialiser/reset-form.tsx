"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { resetAction, type PublicResult } from "../compte/actions";
import { Label, LineInput } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { SubmitPill } from "@/components/submit-pill";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<PublicResult | null, FormData>(resetAction, null);
  const [show, setShow] = useState(false);
  if (state?.ok)
    return (
      <div className="space-y-5">
        <Alert variant="success">{state.message}</Alert>
        <Link href="/connexion" className="flex h-14 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-white">
          Se connecter
        </Link>
      </div>
    );
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="token" value={token} />
      <div>
        <Label htmlFor="password">Nouveau mot de passe</Label>
        <div className="relative">
          <LineInput id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required className="pr-20" />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-0 top-1/2 -translate-y-1/2 text-xs font-medium text-mute hover:text-ink">
            {show ? "Masquer" : "Afficher"}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-mute">8 caractères minimum.</p>
      </div>
      <div>
        <Label htmlFor="confirm">Confirmer le mot de passe</Label>
        <LineInput id="confirm" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required />
      </div>
      {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
      <SubmitPill pending={pending} label="Enregistrer le mot de passe" pendingLabel="Enregistrement…" />
    </form>
  );
}
