"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Camera, Check, Minus, Plus } from "lucide-react";
import { submitDeclaration, type ActionResult } from "./actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { CATEGORIES, CATEGORY_LABELS, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { minutesUntil } from "@/lib/domain/time";
import { compressImage } from "@/lib/client/image";
import { cn } from "@/lib/utils";

const EMOJI: Record<CategoryCode, string> = { PAIN: "🥖", VIENNOISERIE: "🥐", PATISSERIE: "🍰", AUTRE: "🧺" };

type Item = { qty: number; unit: UnitCode };

export interface DeclarationFormProps {
  cutoff: string;
  locked: string | null;
  usual: Partial<Record<CategoryCode, Item>>;
  current: { nothing: boolean; items: Partial<Record<CategoryCode, Item>> } | null;
}

function step(unit: UnitCode) {
  return unit === "KG" ? 0.5 : 1;
}

function formatQty(qty: number, unit: UnitCode) {
  return unit === "KG" ? `${qty.toLocaleString("fr-FR")} kg` : `${qty} pièce${qty > 1 ? "s" : ""}`;
}

function Countdown({ cutoff }: { cutoff: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <span>Limite : {cutoff}</span>;
  const m = minutesUntil(cutoff, now);
  if (m <= 0) return <span>Heure limite ({cutoff}) passée</span>;
  const h = Math.floor(m / 60);
  return (
    <span>
      Encore {h > 0 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${m} min`} pour déclarer (limite {cutoff})
    </span>
  );
}

export function DeclarationForm({ cutoff, locked, usual, current }: DeclarationFormProps) {
  const [state, action] = useActionState<ActionResult | null, FormData>(submitDeclaration, null);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(current === null);
  const [items, setItems] = useState<Partial<Record<CategoryCode, Item>>>(current?.items ?? {});
  const [photo, setPhoto] = useState<File | null>(null);

  useEffect(() => {
    if (state?.ok) {
      setEditing(false);
      setPhoto(null);
    }
  }, [state]);

  const selected = useMemo(() => CATEGORIES.filter((c) => items[c]), [items]);

  function toggle(c: CategoryCode) {
    setItems((prev) => {
      const next = { ...prev };
      if (next[c]) delete next[c];
      else next[c] = usual[c] ?? { qty: c === "PAIN" ? 2 : 1, unit: "KG" };
      return next;
    });
  }

  function change(c: CategoryCode, delta: number) {
    setItems((prev) => {
      const it = prev[c]!;
      const qty = Math.max(step(it.unit), Math.round((it.qty + delta * step(it.unit)) * 10) / 10);
      return { ...prev, [c]: { ...it, qty } };
    });
  }

  function switchUnit(c: CategoryCode, unit: UnitCode) {
    setItems((prev) => ({ ...prev, [c]: { unit, qty: unit === "KG" ? 1 : 5 } }));
  }

  function send(nothing: boolean) {
    const fd = new FormData();
    fd.set(
      "payload",
      JSON.stringify(
        nothing
          ? { nothing: true }
          : { nothing: false, items: selected.map((c) => ({ category: c, ...items[c]! })) },
      ),
    );
    // La compression (asynchrone) se fait AVANT la transition : après un `await`,
    // React perd le contexte de transition et signale une erreur.
    void (async () => {
      if (!nothing && photo) fd.set("photo", await compressImage(photo));
      startTransition(() => {
        action(fd);
      });
    })();
  }

  const header = (
    <p className="mb-3 rounded-xl bg-brand-100 px-3 py-2 text-center text-base font-semibold text-brand-900" aria-live="polite">
      <Countdown cutoff={cutoff} />
    </p>
  );

  // Déclaration déjà faite : résumé
  if (!editing && current) {
    return (
      <div>
        {header}
        {state?.ok && <Alert variant="success" className="mb-3">{state.message}</Alert>}
        <div className="rounded-2xl border-2 border-green-600 bg-green-50 p-4">
          <p className="flex items-center gap-2 text-lg font-bold text-green-900">
            <Check className="h-6 w-6" aria-hidden /> Déclaration du jour envoyée
          </p>
          {current.nothing ? (
            <p className="mt-2 text-green-950">Rien à collecter aujourd&apos;hui.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-green-950">
              {CATEGORIES.filter((c) => current.items[c]).map((c) => (
                <li key={c} className="text-lg">
                  {EMOJI[c]} {CATEGORY_LABELS[c]} : <strong>{formatQty(current.items[c]!.qty, current.items[c]!.unit)}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
        {locked ? (
          <Alert variant="info" className="mt-3">{locked} Pour toute correction, utilisez « Signaler un problème ».</Alert>
        ) : (
          <Button variant="outline" size="lg" className="mt-3 w-full" onClick={() => setEditing(true)}>
            Modifier ma déclaration
          </Button>
        )}
      </div>
    );
  }

  if (locked) {
    return (
      <div>
        {header}
        <Alert variant="warning">{locked} Si vous avez des invendus, utilisez « Signaler un problème ».</Alert>
      </div>
    );
  }

  return (
    <div>
      {header}
      <h1 className="mb-2 text-xl font-bold">Qu&apos;avez-vous à donner ce soir ?</h1>
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="Catégories d'invendus">
        {CATEGORIES.map((c) => {
          const on = !!items[c];
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(c)}
              className={cn(
                "flex h-28 flex-col items-center justify-center rounded-2xl border-4 text-lg font-bold transition-colors",
                on ? "border-brand-600 bg-brand-50 text-brand-900" : "border-stone-200 bg-white text-stone-900 hover:border-stone-300",
              )}
            >
              <span className="text-4xl" aria-hidden>{EMOJI[c]}</span>
              {CATEGORY_LABELS[c]}
              {on && <span className="text-sm font-semibold">{formatQty(items[c]!.qty, items[c]!.unit)}</span>}
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <div className="mt-4 space-y-3">
          {selected.map((c) => {
            const it = items[c]!;
            return (
              <div key={c} className="rounded-2xl border border-stone-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{EMOJI[c]} {CATEGORY_LABELS[c]}</p>
                  <div className="flex rounded-lg border-2 border-stone-300 text-sm font-semibold" role="radiogroup" aria-label={`Unité pour ${CATEGORY_LABELS[c]}`}>
                    {(["KG", "PIECES"] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        role="radio"
                        aria-checked={it.unit === u}
                        onClick={() => switchUnit(c, u)}
                        className={cn("px-3 py-1.5", it.unit === u ? "bg-stone-800 text-white" : "text-stone-800")}
                      >
                        {u === "KG" ? "kg" : "pièces"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Button variant="secondary" size="lg" className="w-16" onClick={() => change(c, -1)} aria-label={`Moins de ${CATEGORY_LABELS[c]}`}>
                    <Minus className="h-6 w-6" aria-hidden />
                  </Button>
                  <output className="flex-1 text-center text-2xl font-extrabold" aria-live="polite">
                    {formatQty(it.qty, it.unit)}
                  </output>
                  <Button variant="secondary" size="lg" className="w-16" onClick={() => change(c, 1)} aria-label={`Plus de ${CATEGORY_LABELS[c]}`}>
                    <Plus className="h-6 w-6" aria-hidden />
                  </Button>
                </div>
              </div>
            );
          })}

          <label className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-400 bg-white font-semibold text-stone-800 focus-within:outline focus-within:outline-3 focus-within:outline-blue-700">
            <Camera className="h-5 w-5" aria-hidden />
            {photo ? `Photo : ${photo.name}` : "Ajouter une photo (facultatif)"}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      )}

      {state && !state.ok && <Alert variant="danger" className="mt-3">{state.message}</Alert>}

      <div className="mt-4 space-y-3">
        <Button size="xl" className="w-full" disabled={pending || selected.length === 0} onClick={() => send(false)}>
          {pending ? "Envoi…" : "Envoyer ma déclaration"}
        </Button>
        <Button variant="outline" size="lg" className="w-full" disabled={pending} onClick={() => send(true)}>
          Rien à déclarer aujourd&apos;hui
        </Button>
        {current && (
          <Button variant="ghost" className="w-full" onClick={() => setEditing(false)}>
            Annuler la modification
          </Button>
        )}
      </div>
    </div>
  );
}
