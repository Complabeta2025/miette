"use client";

import { useActionState } from "react";
import { forgotAction, type PublicResult } from "../compte/actions";
import { Label, LineInput } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { SubmitPill } from "@/components/submit-pill";

export function ForgotForm() {
  const [state, action, pending] = useActionState<PublicResult | null, FormData>(forgotAction, null);
  if (state?.ok) return <Alert variant="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-6">
      <div>
        <Label htmlFor="email">Email</Label>
        <LineInput id="email" name="email" type="email" autoComplete="email" placeholder="vous@boulangerie.fr" required />
      </div>
      {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
      <SubmitPill pending={pending} label="Recevoir le lien" pendingLabel="Envoi…" />
    </form>
  );
}
