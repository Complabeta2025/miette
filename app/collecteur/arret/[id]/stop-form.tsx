"use client";

import { useState } from "react";
import { Camera, Check, X } from "lucide-react";
import { submit } from "@/lib/client/sync-queue";
import { compressImage } from "@/lib/client/image";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { CATEGORIES, CATEGORY_LABELS, type CategoryCode } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export interface StopFormProps {
  stopId: string;
  nextHref: string;
  estimates: Partial<Record<CategoryCode, number>>;
  existing: {
    status: "A_FAIRE" | "COLLECTE" | "ABSENT" | "ANNULE";
    weights: Partial<Record<CategoryCode, number>>;
    temperatureC: number | null;
    visualCheckOk: boolean | null;
    notes: string | null;
  };
}

function parseNum(s: string): number | null {
  const v = Number(s.replace(",", ".").trim());
  return s.trim() === "" || !Number.isFinite(v) ? null : v;
}

export function StopForm({ stopId, nextHref, estimates, existing }: StopFormProps) {
  const initialCats = CATEGORIES.filter((c) => existing.weights[c] !== undefined || estimates[c] !== undefined);
  const [mode, setMode] = useState<"COLLECTE" | "ABSENT" | null>(existing.status === "ABSENT" ? "ABSENT" : existing.status === "COLLECTE" ? "COLLECTE" : null);
  const [weights, setWeights] = useState<Record<string, string>>(
    Object.fromEntries((initialCats.length ? initialCats : (["PAIN"] as CategoryCode[])).map((c) => [c, String(existing.weights[c] ?? "")])),
  );
  const [temp, setTemp] = useState(existing.temperatureC?.toString() ?? "");
  const [visual, setVisual] = useState<boolean | null>(existing.visualCheckOk);
  const [notes, setNotes] = useState(existing.notes ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ variant: "success" | "warning" | "danger"; text: string } | null>(null);

  const cats = Object.keys(weights) as CategoryCode[];
  const missing = CATEGORIES.filter((c) => !cats.includes(c));

  async function save() {
    setMsg(null);
    if (!mode) return;
    const payload = {
      clientId: crypto.randomUUID(),
      status: mode,
      weights: mode === "COLLECTE" ? cats.map((c) => ({ category: c, kg: parseNum(weights[c]) ?? 0 })).filter((w) => w.kg > 0) : [],
      temperatureC: parseNum(temp),
      visualCheckOk: mode === "COLLECTE" ? visual : null,
      notes: notes.trim() || null,
      collectedAt: new Date().toISOString(),
    };
    if (mode === "COLLECTE") {
      if (payload.weights.length === 0) return setMsg({ variant: "danger", text: "Indiquez au moins un poids." });
      if (visual === null) return setMsg({ variant: "danger", text: "Le contrôle visuel est obligatoire." });
    }
    setBusy(true);
    const r = await submit(`/api/collecteur/arrets/${stopId}`, payload, photo ? await compressImage(photo) : null);
    setBusy(false);
    if (r.result === "error") return setMsg({ variant: "danger", text: r.error ?? "Erreur." });
    setMsg(
      r.result === "sent"
        ? { variant: "success", text: "Enlèvement enregistré." }
        : { variant: "warning", text: "Pas de réseau : enlèvement gardé sur le téléphone, il sera envoyé automatiquement." },
    );
    setTimeout(() => (window.location.href = nextHref), r.result === "sent" ? 700 : 1800);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Résultat du passage">
        <button
          type="button"
          role="radio"
          aria-checked={mode === "COLLECTE"}
          onClick={() => setMode("COLLECTE")}
          className={cn("flex h-16 items-center justify-center gap-2 rounded-2xl border text-base font-semibold transition-colors duration-300", mode === "COLLECTE" ? "border-ok bg-[#e8f1e5] text-[#2f5529]" : "border-stone-300 bg-white text-ink")}
        >
          <Check className="h-5 w-5" aria-hidden /> Collecté
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "ABSENT"}
          onClick={() => setMode("ABSENT")}
          className={cn("flex h-16 items-center justify-center gap-2 rounded-2xl border text-base font-semibold transition-colors duration-300", mode === "ABSENT" ? "border-chip-ink bg-chip text-chip-ink" : "border-stone-300 bg-white text-ink")}
        >
          <X className="h-5 w-5" aria-hidden /> Rien / fermé
        </button>
      </div>

      {mode === "COLLECTE" && (
        <fieldset className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <legend className="px-1 text-sm font-semibold">Poids réels (kg)</legend>
          {cats.map((c) => (
            <div key={c} className="flex items-center gap-3">
              <Label htmlFor={`w-${c}`} className="mb-0 w-32 shrink-0 text-base">
                {CATEGORY_LABELS[c]}
                {estimates[c] !== undefined && <span className="block text-xs font-normal text-stone-600">estimé {estimates[c]!.toLocaleString("fr-FR")} kg</span>}
              </Label>
              <Input
                id={`w-${c}`}
                inputMode="decimal"
                placeholder="0,0"
                value={weights[c]}
                onChange={(e) => setWeights({ ...weights, [c]: e.target.value })}
                className="text-xl font-extrabold tracking-tight"
              />
            </div>
          ))}
          {missing.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {missing.map((c) => (
                <Button key={c} variant="outline" size="sm" onClick={() => setWeights({ ...weights, [c]: "" })}>
                  + {CATEGORY_LABELS[c]}
                </Button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {mode === "COLLECTE" && (
        <fieldset className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <legend className="px-1 text-sm font-semibold">Traçabilité (HACCP simplifié)</legend>
          <div>
            <Label htmlFor="temp">Température de transport (°C)</Label>
            <Input id="temp" inputMode="decimal" placeholder="ex. 15" value={temp} onChange={(e) => setTemp(e.target.value)} />
          </div>
          <div role="radiogroup" aria-label="Contrôle visuel des produits">
            <p className="mb-1 text-sm font-semibold">Contrôle visuel (emballage, aspect, absence de nuisibles)</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant={visual === true ? "success" : "outline"} role="radio" aria-checked={visual === true} onClick={() => setVisual(true)}>
                Conforme
              </Button>
              <Button variant={visual === false ? "danger" : "outline"} role="radio" aria-checked={visual === false} onClick={() => setVisual(false)}>
                Non conforme
              </Button>
            </div>
            {visual === false && <p className="mt-1 text-sm text-red-800">Précisez le problème dans la note : le lot sera orienté vers la méthanisation.</p>}
          </div>
        </fieldset>
      )}

      {mode && (
        <>
          <div>
            <Label htmlFor="notes">Note (facultatif)</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={mode === "ABSENT" ? "Ex. : boutique fermée, rien à donner…" : ""} />
          </div>
          <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-stone-300 bg-white text-sm font-medium text-soft hover:text-ink focus-within:outline focus-within:outline-2 focus-within:outline-ink">
            <Camera className="h-5 w-5" aria-hidden />
            {photo ? `Photo : ${photo.name}` : "Ajouter une photo (facultatif)"}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
        </>
      )}

      {msg && <Alert variant={msg.variant}>{msg.text}</Alert>}

      <Button size="xl" className="w-full" disabled={!mode || busy} onClick={save}>
        {busy ? "Enregistrement…" : "Valider l'arrêt"}
      </Button>
    </div>
  );
}
