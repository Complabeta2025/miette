import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { CATEGORIES, CATEGORY_LABELS, DESTINATION_TYPE_LABELS, type DestinationTypeCode } from "@/lib/domain/types";
import { saveDestination, toggleDestination } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Destinations" };

type D = { id?: string; name: string; type: DestinationTypeCode; address: string | null; contact: string | null; acceptedCategories: string[] };

function DestinationFields({ d }: { d: D }) {
  const p = d.id ?? "new";
  return (
    <div className="space-y-3">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`n-${p}`}>Nom</Label><Input id={`n-${p}`} name="name" defaultValue={d.name} required /></div>
        <div>
          <Label htmlFor={`t-${p}`}>Type</Label>
          <Select id={`t-${p}`} name="type" defaultValue={d.type}>
            {Object.entries(DESTINATION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <div><Label htmlFor={`a-${p}`}>Adresse</Label><Input id={`a-${p}`} name="address" defaultValue={d.address ?? ""} /></div>
        <div><Label htmlFor={`c-${p}`}>Contact</Label><Input id={`c-${p}`} name="contact" defaultValue={d.contact ?? ""} /></div>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Catégories acceptées</legend>
        <div className="flex flex-wrap gap-3">
          {CATEGORIES.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="acceptedCategories" value={c} defaultChecked={d.acceptedCategories.includes(c)} className="h-5 w-5" />
              {CATEGORY_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export default async function DestinationsPage() {
  const dests = await prisma.destination.findMany({ orderBy: [{ active: "desc" }, { type: "asc" }, { name: "asc" }] });
  return (
    <div className="space-y-6">
      <PageTitle title="Destinations (transformateurs, associations, méthanisation)" />
      <div className="grid gap-4 lg:grid-cols-2">
        {dests.map((d) => (
          <Card key={d.id} className={d.active ? "" : "opacity-70"}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{d.name}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="info">{DESTINATION_TYPE_LABELS[d.type]}</Badge>
                {!d.active && <Badge>Inactive</Badge>}
              </div>
            </CardHeader>
            <CardContent>
              <ActionForm action={saveDestination}>
                <DestinationFields d={d} />
              </ActionForm>
              <ActionForm action={toggleDestination} submitLabel={d.active ? "Désactiver" : "Réactiver"} variant="outline" size="sm">
                <input type="hidden" name="id" value={d.id} />
              </ActionForm>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Nouvelle destination</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveDestination} submitLabel="Créer">
            <DestinationFields d={{ name: "", type: "ASSOCIATION", address: null, contact: null, acceptedCategories: [...CATEGORIES] }} />
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
