import { getSettings } from "@/lib/services/settings";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/types";
import { saveSettings } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paramètres" };

function F({ name, label, value, hint }: { name: string; label: string; value: string | number; hint?: string }) {
  return (
    <div>
      <Label htmlFor={`s-${name}`}>{label}</Label>
      <Input id={`s-${name}`} name={name} defaultValue={value} inputMode={typeof value === "number" ? "decimal" : undefined} />
      {hint && <p className="mt-1 text-xs text-stone-600">{hint}</p>}
    </div>
  );
}

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <div>
      <PageTitle title="Paramètres" />
      <Card>
        <CardContent className="pt-4">
          <ActionForm action={saveSettings}>
            <h2 className="mb-2 text-lg font-bold">Dépôt (départ et retour des tournées)</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <F name="depotName" label="Nom" value={s.depotName} />
              <F name="depotAddress" label="Adresse" value={s.depotAddress} />
              <F name="depotLat" label="Latitude" value={s.depotLat} />
              <F name="depotLng" label="Longitude" value={s.depotLng} />
            </div>
            <h2 className="mb-2 mt-6 text-lg font-bold">Hypothèses CO₂ et routage</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <F name="co2PerKgFood" label="kg CO₂e évités par kg collecté" value={s.co2PerKgFood} hint="Gaspillage de pain évité (production + fin de vie). Valeur indicative, à ajuster selon votre source." />
              <F name="co2PerKmVeloCargo" label="kg CO₂e / km — vélo-cargo" value={s.co2PerKmVeloCargo} />
              <F name="co2PerKmUtilitaire" label="kg CO₂e / km — utilitaire électrique" value={s.co2PerKmUtilitaire} />
              <F name="detourVeloCargo" label="Coefficient de détour — vélo" value={s.detourVeloCargo} hint="Distance routière ≈ vol d'oiseau × coefficient (sans OSRM)" />
              <F name="detourUtilitaire" label="Coefficient de détour — utilitaire" value={s.detourUtilitaire} />
              <F name="reminderMinutesBefore" label="Rappel (minutes avant l'heure limite)" value={s.reminderMinutesBefore} />
            </div>
            <h2 className="mb-2 mt-6 text-lg font-bold">Conversion pièces → kg</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {CATEGORIES.map((c) => (
                <F key={c} name={`piece_${c}`} label={`${CATEGORY_LABELS[c]} (kg / pièce)`} value={s.pieceToKg[c]} />
              ))}
            </div>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
