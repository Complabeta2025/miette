"use client";

import { useActionState, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Camera, Check } from "lucide-react";
import { submitDeclaration, type ActionResult } from "./actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { CATEGORIES, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { minutesUntil } from "@/lib/domain/time";
import { PRODUCT_VISUALS } from "@/lib/products";
import { compressImage } from "@/lib/client/image";
import { cn } from "@/lib/utils";

type Item = { qty: number; unit: UnitCode };
const EASE = "cubic-bezier(.22,1,.36,1)";

export interface DeclarationFormProps {
  weekdayLabel: string;
  cutoff: string;
  locked: string | null;
  usual: Partial<Record<CategoryCode, Item>>;
  current: { nothing: boolean; items: Partial<Record<CategoryCode, Item>> } | null;
}

const fmtNum = (n: number) => n.toLocaleString("fr-FR");
const unitLabel = (u: UnitCode, n: number) => (u === "KG" ? "kg" : n > 1 ? "pièces" : "pièce");
const fmtQty = (it: Item) => `${fmtNum(it.qty)} ${unitLabel(it.unit, it.qty)}`;
const step = (u: UnitCode) => (u === "KG" ? 0.5 : 1);

function useCountdown(cutoff: string) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return minutesUntil(cutoff, now);
}

function Countdown({ cutoff }: { cutoff: string }) {
  const m = useCountdown(cutoff);
  if (m === null) return <span>Limite&nbsp;: {cutoff}</span>;
  if (m <= 0) return <span>Heure limite ({cutoff}) passée</span>;
  const h = Math.floor(m / 60);
  const left = h > 0 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
  return (
    <span>
      Il reste <b className="font-semibold text-ink">{left}</b>
      <br />
      pour déclarer ce soir.
    </span>
  );
}

/** Assiette qui tourne lentement ; l'ombre reste fixe */
function Plate({ src, className }: { src: string; className?: string }) {
  return (
    <div className={cn("drop-shadow-[0_26px_24px_rgba(60,38,15,0.22)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="plate-spin h-full w-full object-contain" />
    </div>
  );
}

export function DeclarationForm({ weekdayLabel, cutoff, locked, usual, current }: DeclarationFormProps) {
  const [state, action] = useActionState<ActionResult | null, FormData>(submitDeclaration, null);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(current === null);
  const [items, setItems] = useState<Partial<Record<CategoryCode, Item>>>(current?.items ?? {});
  const [cur, setCur] = useState(0);
  const [photo, setPhoto] = useState<File | null>(null);
  const dir = useRef(1);
  const prev = useRef<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const titles = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const lastQty = useRef<string>("");

  useEffect(() => {
    if (state?.ok) {
      setEditing(false);
      setPhoto(null);
    }
  }, [state]);

  const cat = CATEGORIES[cur];
  const visual = PRODUCT_VISUALS[cat];
  const defaultItem = (c: CategoryCode): Item => usual[c] ?? { qty: c === "PAIN" ? 2 : 1, unit: c === "PAIN" || c === "AUTRE" ? "KG" : "PIECES" };
  const shown = items[cat] ?? defaultItem(cat);
  const selected = useMemo(() => CATEGORIES.filter((c) => items[c]), [items]);

  // Transition des assiettes et des titres au changement de catégorie
  useLayoutEffect(() => {
    if (!editing) return;
    const host = stage.current;
    if (!host) return;
    host.querySelectorAll<HTMLElement>("[data-plate]").forEach((el) => {
      const i = Number(el.dataset.plate);
      if (i === cur) {
        el.style.visibility = "visible";
        if (prev.current !== null && prev.current !== cur) {
          el.animate(
            [
              { transform: `translate(${dir.current * 170}px,-150px) rotate(${dir.current * 80}deg) scale(.72)`, opacity: 0, filter: "blur(3px)" },
              { transform: "none", opacity: 1, filter: "blur(0)" },
            ],
            { duration: 1100, easing: EASE, fill: "backwards" },
          );
        }
      } else if (i === prev.current) {
        el.animate(
          [
            { transform: "none", opacity: 1, filter: "blur(0)" },
            { transform: `translate(${-dir.current * 150}px,70px) rotate(${-dir.current * 70}deg) scale(.82)`, opacity: 0, filter: "blur(3px)" },
          ],
          { duration: 950, easing: EASE, fill: "forwards" },
        ).onfinish = () => {
          if (Number(el.dataset.plate) !== cur) el.style.visibility = "hidden";
        };
      } else {
        el.style.visibility = "hidden";
      }
    });
    if (prev.current !== null && prev.current !== cur) {
      titles.current?.querySelectorAll<HTMLElement>("[data-line]").forEach((el, k) =>
        el.animate([{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], { duration: 800, delay: k * 70, easing: EASE, fill: "backwards" }),
      );
    }
    prev.current = cur;
  }, [cur, editing]);

  // Défilement du chiffre quand la quantité change
  useLayoutEffect(() => {
    const key = `${cat}:${shown.qty}:${shown.unit}`;
    if (lastQty.current && lastQty.current !== key && chip.current) {
      chip.current.animate([{ transform: `translateY(${dir.current * 55}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 550, easing: EASE });
    }
    lastQty.current = key;
  }, [cat, shown.qty, shown.unit]);

  function go(i: number, d: number) {
    if (i === cur) return;
    dir.current = d;
    setCur(i);
  }
  function bump(d: number) {
    dir.current = d;
    setItems((p) => {
      const it = p[cat] ?? defaultItem(cat);
      const qty = Math.max(step(it.unit), Math.round((it.qty + d * step(it.unit)) * 10) / 10);
      return { ...p, [cat]: { ...it, qty } };
    });
  }
  function toggle() {
    setItems((p) => {
      const n = { ...p };
      if (n[cat]) delete n[cat];
      else n[cat] = defaultItem(cat);
      return n;
    });
  }
  function setUnit(unit: UnitCode) {
    if (shown.unit === unit) return;
    setItems((p) => ({ ...p, [cat]: { unit, qty: unit === "KG" ? 1 : 5 } }));
  }
  function send(nothing: boolean) {
    const fd = new FormData();
    fd.set("payload", JSON.stringify(nothing ? { nothing: true } : { nothing: false, items: selected.map((c) => ({ category: c, ...items[c]! })) }));
    void (async () => {
      if (!nothing && photo) fd.set("photo", await compressImage(photo));
      startTransition(() => action(fd));
    })();
  }

  const side = (
    <div className="w-[38%] min-w-[128px]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute first-letter:uppercase">{weekdayLabel}</p>
      <p className="mt-2.5 text-xs leading-relaxed text-soft" aria-live="polite">
        <Countdown cutoff={cutoff} />
      </p>
    </div>
  );
  const header = <div className="flex items-start justify-between gap-4">{side}</div>;

  // ---------- Déclaration déjà faite ----------
  if (!editing && current) {
    const declared = CATEGORIES.filter((c) => current.items[c]);
    return (
      <div className="space-y-6">
        {header}
        {state?.ok && <Alert variant="success">{state.message}</Alert>}
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ok">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ok text-white">
              <Check className="h-3.5 w-3.5" aria-hidden />
            </span>
            Déclaration du jour envoyée
          </p>
          {current.nothing ? (
            <p className="mt-3 text-2xl font-light uppercase text-ink">Rien à collecter aujourd’hui.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-4">
              {declared.map((c) => (
                <li key={c} className="flex items-center gap-3">
                  <Plate src={PRODUCT_VISUALS[c].image} className="h-16 w-16 shrink-0" />
                  <span className="text-sm text-soft">
                    <span className="block font-semibold text-ink">{PRODUCT_VISUALS[c].label} :</span>
                    {fmtQty(current.items[c]!)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {locked ? (
          <Alert variant="info">{locked} Pour toute correction, utilisez « Signaler un problème ».</Alert>
        ) : (
          <Button variant="outline" size="lg" className="w-full" onClick={() => setEditing(true)}>
            Modifier ma déclaration
          </Button>
        )}
      </div>
    );
  }

  if (locked) {
    return (
      <div className="space-y-5">
        {header}
        <Alert variant="warning">{locked} Si vous avez des invendus, utilisez « Signaler un problème ».</Alert>
      </div>
    );
  }

  const included = !!items[cat];

  // ---------- Saisie (carrousel) ----------
  return (
    <div>
      <h1 className="sr-only">Qu’avez-vous à donner ce soir ?</h1>

      <div className="relative h-[340px] sm:h-[370px]">
        <div className="absolute left-0 top-3 z-10">{side}</div>
        {/* Indicateur de catégorie */}
        <div className="absolute left-[-14px] top-[150px] flex flex-col gap-2.5" aria-hidden>
          {CATEGORIES.map((c, i) => (
            <span key={c} className={cn("w-[3px] rounded-full bg-stone-300 transition-all duration-500 ease-[var(--ease-soft)]", i === cur ? "h-[18px] bg-ink" : "h-[3px]")} />
          ))}
        </div>
        <div ref={stage} className="pointer-events-none absolute right-[-30px] top-0 aspect-square w-[66%] max-w-[300px]" aria-hidden>
          {CATEGORIES.map((c, i) => (
            <div key={c} data-plate={i} className="absolute inset-0" style={{ visibility: i === 0 ? "visible" : "hidden" }}>
              <Plate src={PRODUCT_VISUALS[c].image} className="h-full w-full" />
            </div>
          ))}
        </div>
        <div ref={titles} className="absolute bottom-0 left-0 right-0" aria-live="polite">
          <span className="block overflow-hidden">
            <span data-line className="block text-2xl font-light uppercase leading-tight tracking-wide text-ink">{visual.article}</span>
          </span>
          <span className="block overflow-hidden">
            <span data-line className={cn("block font-extrabold uppercase leading-none tracking-tight text-ink", visual.plural.length > 12 ? "text-[32px]" : visual.plural.length > 9 ? "text-[36px]" : "text-[40px]")}>
              {visual.plural}
            </span>
          </span>
        </div>
      </div>

      {/* Quantité */}
      <div className="mt-5 flex items-center gap-3">
        <div className={cn("flex h-16 w-[72px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-[14px] transition-colors duration-500", included ? "bg-chip text-chip-ink" : "bg-stone-100 text-soft")}>
          <span ref={chip} className="flex flex-col items-center" aria-live="polite">
            <output className="text-2xl font-extrabold leading-none tracking-tight">{fmtNum(shown.qty)}</output>
            <span className="mt-1 text-[10px] font-semibold">{unitLabel(shown.unit, shown.qty)}</span>
          </span>
        </div>
        <button type="button" onClick={() => bump(-1)} aria-label={`Moins de ${visual.label}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-lg text-ink transition-transform duration-300 active:scale-90">
          −
        </button>
        <button type="button" onClick={() => bump(1)} aria-label={`Plus de ${visual.label}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-lg text-ink transition-transform duration-300 active:scale-90">
          +
        </button>
        <div className="ml-auto flex flex-col items-end gap-2">
          <div className="flex gap-4 text-xs font-semibold" role="radiogroup" aria-label={`Unité pour ${visual.label}`}>
            {(["KG", "PIECES"] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={shown.unit === u} onClick={() => setUnit(u)} className={cn("border-b-[1.5px] pb-1 transition-colors duration-300", shown.unit === u ? "border-ink text-ink" : "border-transparent text-mute")}>
                {u === "KG" ? "kg" : "pièces"}
              </button>
            ))}
          </div>
          <button type="button" aria-pressed={included} onClick={toggle} className={cn("flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors duration-300", included ? "bg-ok text-white" : "border border-stone-300 text-ink")}>
            {included ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden /> Ajouté
              </>
            ) : (
              "Ajouter"
            )}
          </button>
        </div>
      </div>
      <p className="mt-4 min-h-10 text-xs leading-relaxed text-soft">
        {visual.desc}
        {usual[cat] && ` D’habitude : ${fmtQty(usual[cat]!)}.`}
      </p>

      {/* Vignettes */}
      <div className="mt-3 flex items-end gap-1">
        <button type="button" aria-label="Catégorie précédente" onClick={() => go((cur + 3) % 4, -1)} className="flex h-12 w-7 items-center justify-center text-ink">
          ←
        </button>
        {CATEGORIES.map((c, i) => (
          <button
            key={c}
            type="button"
            onClick={() => go(i, i > cur ? 1 : -1)}
            aria-label={`${PRODUCT_VISUALS[c].label}${items[c] ? ` (${fmtQty(items[c]!)})` : ""}`}
            aria-current={i === cur}
            className={cn("relative flex flex-1 flex-col items-center gap-2 text-[11px] transition-colors duration-300", i === cur ? "font-semibold text-ink" : "text-mute")}
          >
            <span className={cn("absolute right-[calc(50%-30px)] top-[-6px] z-10 flex h-4 w-4 items-center justify-center rounded-full bg-ok text-white shadow-[0_0_0_2px_#fff] transition-transform duration-500 ease-[var(--ease-soft)]", items[c] ? "scale-100" : "scale-0")} aria-hidden>
              <Check className="h-2.5 w-2.5" />
            </span>
            <span className={cn("block h-[50px] w-[50px] rounded-full transition-[transform,box-shadow] duration-500 ease-[var(--ease-soft)]", i === cur && "-translate-y-1.5 scale-110 shadow-[0_0_0_2px_#fff,0_0_0_3px_var(--color-ink)]")}>
              <Plate src={PRODUCT_VISUALS[c].image} className="h-full w-full" />
            </span>
            {PRODUCT_VISUALS[c].label}
          </button>
        ))}
        <button type="button" aria-label="Catégorie suivante" onClick={() => go((cur + 1) % 4, 1)} className="flex h-12 w-7 items-center justify-center text-ink">
          →
        </button>
      </div>

      {/* Photo et envoi */}
      <div className="mt-8 space-y-4">
        {selected.length > 0 && (
          <label className="flex cursor-pointer items-center justify-center gap-2 text-xs font-medium text-soft hover:text-ink focus-within:underline">
            <Camera className="h-4 w-4" aria-hidden />
            {photo ? `Photo : ${photo.name}` : "Ajouter une photo (facultatif)"}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
        )}
        <p className="text-xs text-mute">
          {selected.length === 0 ? (
            "Choisissez une catégorie, ajustez la quantité, envoyez."
          ) : (
            selected.map((c, k) => (
              <span key={c}>
                {k > 0 && " · "}
                <b className="font-semibold text-ink">{PRODUCT_VISUALS[c].label}</b> {fmtQty(items[c]!)}
              </span>
            ))
          )}
        </p>
        {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
        <button
          type="button"
          disabled={pending || selected.length === 0}
          onClick={() => send(false)}
          className="flex h-14 w-full items-center justify-between rounded-full bg-ink pl-6 pr-2 text-[15px] font-semibold text-white transition-[transform,opacity] duration-300 active:scale-[0.98] disabled:opacity-40"
        >
          {pending ? "Envoi…" : "Envoyer ma déclaration"}
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-ink">{selected.length}</span>
        </button>
        <button type="button" disabled={pending} onClick={() => send(true)} className="block w-full text-center text-sm font-medium text-soft hover:text-ink disabled:opacity-40">
          Rien à déclarer aujourd’hui
        </button>
        {current && (
          <button type="button" onClick={() => setEditing(false)} className="block w-full text-center text-xs text-mute hover:text-ink">
            Annuler la modification
          </button>
        )}
      </div>
    </div>
  );
}
