"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FormResult {
  ok: boolean;
  message: string;
}

/** Formulaire générique branché sur une server action, avec retour d'erreur / succès */
export function ActionForm({
  action,
  submitLabel = "Enregistrer",
  children,
  className,
  buttonClassName,
  variant = "default",
  size = "md",
}: {
  action: (prev: FormResult | null, fd: FormData) => Promise<FormResult>;
  submitLabel?: string;
  children?: React.ReactNode;
  className?: string;
  /** Classes du bouton d'envoi (ex. pleine largeur) */
  buttonClassName?: string;
  variant?: "default" | "outline" | "secondary" | "danger" | "success";
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {children}
      {state && (
        <Alert variant={state.ok ? "success" : "danger"} className="mt-3">
          {state.message}
        </Alert>
      )}
      <Button type="submit" variant={variant} size={size} className={cn("mt-3", buttonClassName)} disabled={pending}>
        {pending ? "…" : submitLabel}
      </Button>
    </form>
  );
}
