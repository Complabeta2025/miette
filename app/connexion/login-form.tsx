"use client";

import { useActionState, useState } from "react";
import { loginAction } from "./actions";
import { LineInput, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

export function LoginForm() {
  const [error, action, pending] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="space-y-5">
      <div>
        <Label htmlFor="email">Email</Label>
        <LineInput id="email" name="email" type="email" autoComplete="username" placeholder="vous@boulangerie.fr" required />
      </div>
      <div>
        <Label htmlFor="password">Mot de passe</Label>
        <div className="relative">
          <LineInput id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-20" />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-0 top-1/2 -translate-y-1/2 text-xs font-medium text-mute hover:text-ink">
            {show ? "Masquer" : "Afficher"}
          </button>
        </div>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className="group flex h-14 w-full items-center justify-between rounded-full bg-ink pl-6 pr-2 text-[15px] font-semibold text-white transition-transform duration-300 active:scale-[0.98] disabled:opacity-50"
      >
        {pending ? "Connexion…" : "Se connecter"}
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink transition-transform duration-500 ease-[var(--ease-soft)] group-hover:translate-x-0.5" aria-hidden>
          →
        </span>
      </button>
    </form>
  );
}
