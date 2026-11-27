import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** Sélecteur de jour (formulaire GET, fonctionne sans JavaScript) */
export function DayPicker({ day, action }: { day: string; action: string }) {
  return (
    <form action={action} className="flex items-end gap-2">
      <div>
        <Label htmlFor="jour" className="sr-only">Jour</Label>
        <Input id="jour" type="date" name="jour" defaultValue={day} className="h-10" />
      </div>
      <Button type="submit" variant="outline" size="sm" className="h-10">Afficher</Button>
    </form>
  );
}
