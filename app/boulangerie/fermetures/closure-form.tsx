"use client";

import { useActionState } from "react";
import { addClosureAction, removeClosureAction, type ActionResult } from "../actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

export function ClosureForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(addClosureAction, null);
  return (
    <form action={action} className="space-y-4 rounded-2xl border border-line bg-white p-5">
      <div>
        <Label htmlFor="closure-day">Date de fermeture</Label>
        <Input id="closure-day" name="day" type="date" min={today} defaultValue={today} required />
      </div>
      <div>
        <Label htmlFor="closure-reason">Motif (facultatif)</Label>
        <Input id="closure-reason" name="reason" maxLength={200} placeholder="ex. congés, travaux" />
      </div>
      {state && <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Enregistrement…" : "Indiquer la fermeture"}
      </Button>
    </form>
  );
}

export function RemoveClosure({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(removeClosureAction, null);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {state && !state.ok && <span className="text-xs text-red-800">{state.message}</span>}
      <Button type="submit" size="sm" variant="outline" disabled={pending}>Annuler</Button>
    </form>
  );
}
