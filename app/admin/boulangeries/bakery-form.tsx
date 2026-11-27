"use client";

import { useActionState, useRef, useState } from "react";
import { geocodeAddress, saveBakery } from "../actions";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import type { FormResult } from "@/components/admin/action-form";

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export interface BakeryValues {
  id?: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  lat: number | string;
  lng: number | string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  declarationCutoff: string;
  closedDays: number[];
  avgDailyProductionKg: number | null;
}

function Field({ label, name, defaultValue, ...rest }: { label: string; name: string; defaultValue?: string | number | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <div>
      <Label htmlFor={`f-${name}`}>{label}</Label>
      <Input id={`f-${name}`} name={name} defaultValue={defaultValue ?? ""} {...rest} />
    </div>
  );
}

export function BakeryForm({ values }: { values: BakeryValues }) {
  const [state, action, pending] = useActionState<FormResult | null, FormData>(saveBakery, null);
  const [geo, setGeo] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function geocode() {
    const f = formRef.current!;
    const q = `${(f.elements.namedItem("address") as HTMLInputElement).value} ${(f.elements.namedItem("postalCode") as HTMLInputElement).value} ${(f.elements.namedItem("city") as HTMLInputElement).value}`;
    setGeo("Recherche…");
    const r = await geocodeAddress(q);
    if (!r) return setGeo("Adresse introuvable ou service indisponible : saisissez les coordonnées à la main.");
    (f.elements.namedItem("lat") as HTMLInputElement).value = String(r.lat);
    (f.elements.namedItem("lng") as HTMLInputElement).value = String(r.lng);
    setGeo(`Trouvé : ${r.label}`);
  }

  return (
    <form ref={formRef} action={action} className="space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom" name="name" defaultValue={values.name} required />
        <Field label="Contact" name="contactName" defaultValue={values.contactName} />
        <Field label="Adresse" name="address" defaultValue={values.address} required />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code postal" name="postalCode" defaultValue={values.postalCode} required inputMode="numeric" />
          <Field label="Ville" name="city" defaultValue={values.city} required />
        </div>
        <Field label="Téléphone" name="phone" defaultValue={values.phone} type="tel" />
        <Field label="Email (rappels)" name="email" defaultValue={values.email} type="email" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude" name="lat" defaultValue={values.lat} required inputMode="decimal" />
          <Field label="Longitude" name="lng" defaultValue={values.lng} required inputMode="decimal" />
        </div>
        <div className="flex items-end">
          <Button type="button" variant="outline" onClick={geocode}>Géolocaliser l&apos;adresse</Button>
        </div>
      </div>
      {geo && <p className="text-sm text-stone-700" role="status">{geo}</p>}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Heure limite de déclaration" name="declarationCutoff" defaultValue={values.declarationCutoff} type="time" required />
        <Field label="Passage à partir de" name="pickupWindowStart" defaultValue={values.pickupWindowStart} type="time" required />
        <Field label="Passage jusqu'à" name="pickupWindowEnd" defaultValue={values.pickupWindowEnd} type="time" required />
        <Field label="Production moyenne (kg/j)" name="avgDailyProductionKg" defaultValue={values.avgDailyProductionKg} inputMode="decimal" />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Jours de fermeture</legend>
        <div className="flex flex-wrap gap-3">
          {DAYS.map((d, i) => (
            <label key={d} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="closedDays" value={i} defaultChecked={values.closedDays.includes(i)} className="h-5 w-5" />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      {state && <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
    </form>
  );
}
