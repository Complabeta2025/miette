"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Result = { ok: boolean; message: string } | null;

/** Action qui demande d'abord une confirmation (retirer un panier réservé, supprimer un panier) */
export function ConfirmAction({
  action,
  label,
  question,
  confirmLabel,
  variant = "outline",
}: {
  action: (prev: Result, fd: FormData) => Promise<Result & object>;
  label: string;
  question: string;
  confirmLabel: string;
  variant?: "outline" | "danger";
}) {
  const [asking, setAsking] = useState(false);
  const [state, formAction, pending] = useActionState<Result, FormData>(action, null);
  return (
    <div className="pt-1">
      {asking ? (
        <form action={formAction} role="group" aria-label={question} className="space-y-2 rounded-2xl bg-stone-100 p-3">
          <p className="text-sm text-ink">{question}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" size="sm" disabled={pending}>
              {pending ? "…" : confirmLabel}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)} disabled={pending}>
              Annuler
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant={variant} size="sm" onClick={() => setAsking(true)}>
          {label}
        </Button>
      )}
      {state && !state.ok && (
        <Alert variant="danger" className="mt-2">
          {state.message}
        </Alert>
      )}
    </div>
  );
}
