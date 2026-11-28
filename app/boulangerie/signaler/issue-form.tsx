"use client";

import { useActionState } from "react";
import { reportIssue, type ActionResult } from "../actions";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

export function IssueForm({ defaultType = "COLLECTEUR_ABSENT" }: { defaultType?: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(reportIssue, null);
  if (state?.ok) return <Alert variant="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="type">Type de problème</Label>
        <Select id="type" name="type" defaultValue={defaultType}>
          <option value="COLLECTEUR_ABSENT">Le collecteur n&apos;est pas passé</option>
          <option value="QUANTITE_ERRONEE">Erreur dans la quantité déclarée</option>
          <option value="CORRECTION_DECLARATION">Corriger ma déclaration après l&apos;heure limite</option>
          <option value="AUTRE">Autre problème</option>
        </Select>
      </div>
      <div>
        <Label htmlFor="message">Message</Label>
        <Textarea id="message" name="message" required minLength={3} placeholder="Ex. : j'ai déclaré 4 kg au lieu de 14 kg" />
      </div>
      {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Envoi…" : "Envoyer le signalement"}
      </Button>
    </form>
  );
}
