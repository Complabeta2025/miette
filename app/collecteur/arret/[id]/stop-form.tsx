"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { submit } from "@/lib/client/sync-queue";
import { compressImage } from "@/lib/client/image";
import { PhotoField } from "@/components/camera-capture";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { CATEGORIES, CATEGORY_LABELS, STOP_REASONS, type CategoryCode } from "@/lib/domain/types";
import { cashDueCents, formatEuros, parseEuros, centsToInput } from "@/lib/domain/pricing";
import { formatKg } from "@/lib/domain/conversion";
import { cn } from "@/lib/utils";

export interface StopFormProps {
  stopId: string;
  /** Point d'entrée d'enregistrement (collecteur par défaut ; l'administration utilise la saisie de secours) */
  endpoint?: string;
  nextHref: string;
  estimates: Partial<Record<CategoryCode, number>>;
  /** Place restante dans le véhicule pour la rotation de cet arrêt (kg) */
  capacityLeftKg: number;
  deferred: boolean;
  saleLines: { category: CategoryCode; unit: "KG" | "PIECES"; unitPriceCents: number; declaredQty: number }[];
  existing: {
    status: "A_FAIRE" | "COLLECTE" | "PARTIEL" | "REFUSE" | "ABSENT" | "ANNULE" | "REPORTE";
    reason: string | null;
    cashReceivedCents: number | null;
    pieces: Partial<Record<CategoryCode, number>>;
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

type Mode = "COLLECTE" | "PARTIEL" | "REFUSE" | "ABSENT";
const MODES: { value: Mode; label: string; icon: "check" | "x" }[] = [
  { value: "COLLECTE", label: "Collecté", icon: "check" },
  { value: "PARTIEL", label: "Collecte partielle", icon: "check" },
  { value: "REFUSE", label: "Refusé", icon: "x" },
  { value: "ABSENT", label: "Absent / fermé", icon: "x" },
];
const REASONS_BY_MODE: Record<Mode, string[]> = {
  COLLECTE: [],
  PARTIEL: ["QUANTITE_DIFFERENTE", "CAPACITE", "NON_CONFORME", "AUTRE"],
  REFUSE: ["NON_CONFORME", "TEMPERATURE", "AUTRE"],
  ABSENT: ["FERME", "RIEN_A_REMETTRE", "ANNULE_BOULANGERIE", "AUTRE"],
};

export function StopForm({ stopId, endpoint, nextHref, estimates, capacityLeftKg, deferred, saleLines, existing }: StopFormProps) {
  const initialCats = CATEGORIES.filter((c) => existing.weights[c] !== undefined || estimates[c] !== undefined);
  const [mode, setMode] = useState<Mode | null>(["COLLECTE", "PARTIEL", "REFUSE", "ABSENT"].includes(existing.status) ? (existing.status as Mode) : null);
  const [reason, setReason] = useState<string>(existing.reason ?? "");
  const [pieces, setPieces] = useState<Record<string, string>>(Object.fromEntries(Object.entries(existing.pieces).map(([k, v]) => [k, String(v)])));
  const [cash, setCash] = useState(existing.cashReceivedCents !== null ? centsToInput(existing.cashReceivedCents) : "");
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
  const taking = mode === "COLLECTE" || mode === "PARTIEL";
  const totalKg = cats.reduce((s, c) => s + (parseNum(weights[c]) ?? 0), 0);
  const overCapacity = taking && totalKg > capacityLeftKg + 1e-9;
  // Espèces dues recalculées ici pour l'affichage ; le serveur refait le calcul et fait foi
  const due = taking
    ? cashDueCents(
        saleLines.map((l) => ({
          mode: "VENTE" as const,
          unit: l.unit,
          unitPriceCents: l.unitPriceCents,
          actualKg: parseNum(weights[l.category] ?? "") ?? 0,
          piecesTaken: Number(pieces[l.category] ?? "") || 0,
        })),
      )
    : 0;
  const missing = CATEGORIES.filter((c) => !cats.includes(c));

  async function save() {
    setMsg(null);
    if (!mode) return;
    const payload = {
      clientId: crypto.randomUUID(),
      status: mode,
      weights: taking
        ? cats.map((c) => ({ category: c, kg: parseNum(weights[c]) ?? 0, pieces: pieces[c] !== undefined && pieces[c] !== "" ? Number(pieces[c]) : null })).filter((w) => w.kg > 0)
        : [],
      temperatureC: parseNum(temp),
      visualCheckOk: taking ? visual : null,
      reason: mode === "COLLECTE" ? null : reason || null,
      cashReceivedCents: taking && saleLines.length > 0 ? parseEuros(cash) : null,
      notes: notes.trim() || null,
      collectedAt: new Date().toISOString(),
    };
    if (taking) {
      if (payload.weights.length === 0) return setMsg({ variant: "danger", text: "Indiquez au moins un poids." });
      if (visual === null) return setMsg({ variant: "danger", text: "Le contrôle visuel est obligatoire." });
      if (overCapacity) return setMsg({ variant: "danger", text: `Place insuffisante : ${formatKg(capacityLeftKg)} restants. Prenez moins (collecte partielle) ou retournez au dépôt.` });
      for (const l of saleLines) {
        if (l.unit === "PIECES" && (weights[l.category] ?? "") !== "" && (pieces[l.category] ?? "") === "") {
          return setMsg({ variant: "danger", text: `Indiquez le nombre de pièces prises (${CATEGORY_LABELS[l.category]}).` });
        }
      }
      if (saleLines.length > 0 && payload.cashReceivedCents === null) return setMsg({ variant: "danger", text: "Indiquez les espèces remises (0 € si rien)." });
      if (saleLines.length > 0 && payload.cashReceivedCents !== due && !payload.notes) return setMsg({ variant: "danger", text: "Les espèces remises diffèrent du montant dû : expliquez l’écart dans la note." });
    }
    if (mode !== "COLLECTE" && !payload.reason) return setMsg({ variant: "danger", text: "Indiquez le motif." });
    if (payload.reason === "AUTRE" && !payload.notes) return setMsg({ variant: "danger", text: "Précisez le motif dans la note." });
    setBusy(true);
    const r = await submit(endpoint ?? `/api/collecteur/arrets/${stopId}`, payload, photo ? await compressImage(photo) : null);
    setBusy(false);
    if (r.result === "error") return setMsg({ variant: "danger", text: r.error ?? "Erreur." });
    setMsg(
      r.result === "sent"
        ? { variant: "success", text: "Enlèvement enregistré." }
        : { variant: "warning", text: r.error ?? "Pas de réseau : enlèvement gardé sur le téléphone, il sera envoyé automatiquement." },
    );
    setTimeout(() => (window.location.href = nextHref), r.result === "sent" ? 700 : 1800);
  }

  return (
    <div className="space-y-4">
      {deferred && (
        <Alert variant="danger">Cet arrêt est reporté faute de place dans le véhicule : ne pas le servir tant que l’administration ne l’a pas replanifié.</Alert>
      )}
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Résultat du passage">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={mode === m.value}
            disabled={deferred}
            onClick={() => { setMode(m.value); setReason(""); }}
            className={cn(
              "flex min-h-16 items-center justify-center gap-2 rounded-2xl border px-2 text-center text-base font-semibold transition-colors duration-300 disabled:opacity-50",
              mode === m.value ? (m.value === "COLLECTE" ? "border-ok bg-[#e8f1e5] text-[#2f5529]" : "border-chip-ink bg-chip text-chip-ink") : "border-stone-300 bg-white text-ink",
            )}
          >
            {m.icon === "check" ? <Check className="h-5 w-5 shrink-0" aria-hidden /> : <X className="h-5 w-5 shrink-0" aria-hidden />} {m.label}
          </button>
        ))}
      </div>

      {mode && mode !== "COLLECTE" && (
        <div>
          <Label htmlFor="reason">Motif (obligatoire)</Label>
          <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base">
            <option value="">Choisir un motif…</option>
            {REASONS_BY_MODE[mode].map((r) => <option key={r} value={r}>{STOP_REASONS[r]}</option>)}
          </select>
        </div>
      )}

      {taking && (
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
              {saleLines.some((l) => l.category === c && l.unit === "PIECES") && (
                <Input
                  aria-label={`Pièces prises (${CATEGORY_LABELS[c]})`}
                  inputMode="numeric"
                  placeholder="pièces"
                  value={pieces[c] ?? ""}
                  onChange={(e) => setPieces({ ...pieces, [c]: e.target.value.replace(/\D/g, "") })}
                  className="w-24 text-lg font-bold"
                />
              )}
            </div>
          ))}
          <p className={cn("text-sm", overCapacity ? "font-semibold text-red-800" : "text-stone-700")} role={overCapacity ? "alert" : undefined}>
            Place restante dans le véhicule : {formatKg(capacityLeftKg)} · pesé : {formatKg(Math.round(totalKg * 10) / 10)}
            {overCapacity && " — dépasse la place disponible : prenez moins (collecte partielle) ou retournez au dépôt."}
          </p>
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

      {taking && (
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

      {taking && saleLines.length > 0 && (
        <fieldset className="space-y-2 rounded-2xl border border-line bg-white p-4">
          <legend className="px-1 text-sm font-semibold">Espèces (vente)</legend>
          <p className="text-sm">Dû sur les quantités prises : <strong>{formatEuros(due)}</strong></p>
          <Label htmlFor="cash">Espèces effectivement remises (€)</Label>
          <Input id="cash" inputMode="decimal" placeholder="0,00" value={cash} onChange={(e) => setCash(e.target.value)} className="text-xl font-extrabold" />
          {cash !== "" && parseEuros(cash) !== due && <p className="text-sm text-red-800" role="status">Écart avec le montant dû : expliquez-le dans la note.</p>}
        </fieldset>
      )}

      {mode && (
        <>
          <div>
            <Label htmlFor="notes">Note (facultatif)</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={mode === "ABSENT" ? "Ex. : boutique fermée, rien à donner…" : mode === "COLLECTE" ? "" : "Précisez si besoin"} />
          </div>
          <PhotoField value={photo} onChange={setPhoto} />
        </>
      )}

      {msg && <Alert variant={msg.variant}>{msg.text}</Alert>}

      <Button size="xl" className="w-full" disabled={!mode || busy || deferred} onClick={save}>
        {busy ? "Enregistrement…" : "Valider l'arrêt"}
      </Button>
    </div>
  );
}
