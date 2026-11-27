"use client";

import { useActionState } from "react";
import { setProduction, type ActionResult } from "../actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function ProductionForm({ value }: { value: number | null }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(setProduction, null);
  return (
    <form action={action} className="flex items-end gap-2">
      <div className="flex-1">
        <Label htmlFor="prod">Production moyenne par jour (kg)</Label>
        <Input id="prod" name="avgDailyProductionKg" inputMode="decimal" defaultValue={value ?? ""} placeholder="ex. 120" />
      </div>
      <Button type="submit" disabled={pending}>Enregistrer</Button>
      {state && <p className="sr-only" role="status">{state.message}</p>}
    </form>
  );
}
