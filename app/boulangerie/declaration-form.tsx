"use client";

import { useActionState, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { submitDeclaration, type ActionResult } from "./actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { CATEGORIES, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { minutesUntil } from "@/lib/domain/time";
import { PRODUCT_VISUALS, plateImgProps } from "@/lib/products";
import { compressImage } from "@/lib/client/image";
import { PhotoField } from "@/components/camera-capture";
import { CASH_NOTICE, centsToInput, formatEuros, lineTotalCents, parseEuros } from "@/lib/domain/pricing";
import { cn } from "@/lib/utils";

type Mode = "DON" | "VENTE";
type Item = { qty: number; unit: UnitCode; mode: Mode; unitPriceCents: number | null };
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
const itemTotal = (it: Item) => (it.mode === "VENTE" && it.unitPriceCents ? lineTotalCents(it.qty, it.unitPriceCents) : 0);
const perUnit = (u: UnitCode) => (u === "KG" ? "€ / kg" : "€ / pièce");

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
      <img {...plateImgProps(src)} alt="" className="plate-spin h-full w-full object-contain" />
    </div>
  );
}

export function DeclarationForm({ weekdayLabel, cutoff, locked, usual, current }: DeclarationFormProps) {
  const [state, action] = useActionState<ActionResult | null, FormData>(submitDeclaration, null);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(current === null);
  const [items, setItems] = useState<Partial<Record<CategoryCode, Item>>>(current?.items ?? {});
  const [cur, setCur] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [priceText, setPriceText] = useState<Partial<Record<CategoryCode, string>>>(() =>
    Object.fromEntries(CATEGORIES.map((c) => [c, centsToInput((current?.items[c] ?? usual[c])?.unitPriceCents)])),
  );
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
  const defaultItem = (c: CategoryCode): Item =>
    usual[c] ?? { qty: c === "PAIN" ? 2 : 1, unit: c === "PAIN" || c === "AUTRE" ? "KG" : "PIECES", mode: "DON", unitPriceCents: null };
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
    setDraft(null);
    setCur(i);
  }
  function bump(d: number) {
    dir.current = d;
    setDraft(null);
    setItems((p) => {
      const it = p[cat] ?? defaultItem(cat);
      const qty = Math.max(step(it.unit), Math.round((it.qty + d * step(it.unit)) * 10) / 10);
      return { ...p, [cat]: { ...it, qty } };
    });
  }
  /** Saisie au clavier : pièces en nombre entier, kilos au dixième */
  function typeQty(raw: string) {
    const unit = (items[cat] ?? defaultItem(cat)).unit;
    const clean = unit === "PIECES" ? raw.replace(/\D/g, "") : raw.replace(/[^\d,.]/g, "");
    setDraft(clean);
    const v = Number(clean.replace(",", "."));
    if (clean === "" || !Number.isFinite(v) || v <= 0) return;
    const qty = unit === "PIECES" ? Math.round(v) : Math.round(v * 10) / 10;
    setItems((p) => ({ ...p, [cat]: { ...(p[cat] ?? defaultItem(cat)), qty: Math.min(qty, 500) } }));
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
    // Le prix unitaire change de sens (par kg / par pièce) : on le fait ressaisir
    setItems((p) => ({ ...p, [cat]: { ...(p[cat] ?? defaultItem(cat)), unit, qty: unit === "KG" ? 1 : 5, unitPriceCents: null } }));
    setPriceText((t) => ({ ...t, [cat]: "" }));
  }
  function setMode(mode: Mode) {
    setLocalError(null);
    setItems((p) => ({ ...p, [cat]: { ...(p[cat] ?? defaultItem(cat)), mode } }));
  }
  function setPrice(text: string) {
    setLocalError(null);
    setPriceText((t) => ({ ...t, [cat]: text }));
    const cents = parseEuros(text);
    setItems((p) => ({ ...p, [cat]: { ...(p[cat] ?? defaultItem(cat)), mode: "VENTE", unitPriceCents: cents && cents > 0 ? cents : null } }));
  }
  function send(nothing: boolean) {
    if (!nothing) {
      const missing = selected.find((c) => items[c]!.mode === "VENTE" && !items[c]!.unitPriceCents);
      if (missing) {
        go(CATEGORIES.indexOf(missing), CATEGORIES.indexOf(missing) > cur ? 1 : -1);
        setLocalError(`Indiquez le prix de vente pour « ${PRODUCT_VISUALS[missing].label} ».`);
        return;
      }
    }
    setLocalError(null);
    const fd = new FormData();
    fd.set(
      "payload",
      JSON.stringify(
        nothing
          ? { nothing: true }
          : {
              nothing: false,
              items: selected.map((c) => ({ category: c, qty: items[c]!.qty, unit: items[c]!.unit, mode: items[c]!.mode, unitPriceCents: items[c]!.mode === "VENTE" ? items[c]!.unitPriceCents : null })),
            },
      ),
    );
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
                    <span className="block text-xs">
                      {current.items[c]!.mode === "VENTE" ? `Vente · ${formatEuros(itemTotal(current.items[c]!))}` : "Don gratuit"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!current.nothing && declared.some((c) => current.items[c]!.mode === "VENTE") && (
            <p className="mt-5 text-sm text-soft">
              Montant des ventes du jour :{" "}
              <b className="text-base font-extrabold text-ink">{formatEuros(declared.reduce((t, c) => t + itemTotal(current.items[c]!), 0))}</b>
              <span className="mt-1 block text-xs text-mute">{CASH_NOTICE}</span>
            </p>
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

      <div className="relative h-[340px] sm:h-[370px] lg:h-[540px]">
        <div className="absolute left-0 top-3 z-10 lg:top-6">{side}</div>
        {/* Indicateur de catégorie */}
        <div className="absolute left-[-14px] top-[150px] flex flex-col gap-2.5 lg:left-[-28px] lg:top-1/2" aria-hidden>
          {CATEGORIES.map((c, i) => (
            <span key={c} className={cn("w-[3px] rounded-full bg-stone-300 transition-all duration-500 ease-[var(--ease-soft)]", i === cur ? "h-[18px] bg-ink" : "h-[3px]")} />
          ))}
        </div>
        <div ref={stage} className="pointer-events-none absolute right-[-30px] top-0 aspect-square w-[66%] max-w-[300px] sm:max-w-[360px] lg:right-0 lg:top-1/2 lg:w-[min(52%,520px)] lg:max-w-none lg:-translate-y-1/2" aria-hidden>
          {CATEGORIES.map((c, i) => (
            <div key={c} data-plate={i} className="absolute inset-0" style={{ visibility: i === 0 ? "visible" : "hidden" }}>
              <Plate src={PRODUCT_VISUALS[c].image} className="h-full w-full" />
            </div>
          ))}
        </div>
        <div ref={titles} className="absolute bottom-0 left-0 right-0 lg:bottom-auto lg:right-auto lg:top-1/2 lg:-translate-y-1/2" aria-live="polite">
          <span className="block overflow-hidden">
            <span data-line className="block text-2xl font-light uppercase leading-tight tracking-wide text-ink lg:text-4xl xl:text-5xl">{visual.article}</span>
          </span>
          <span className="block overflow-hidden">
            <span data-line className={cn("block font-extrabold uppercase leading-none tracking-tight text-ink", visual.plural.length > 12 ? "text-[32px] lg:text-7xl xl:text-8xl" : visual.plural.length > 9 ? "text-[36px] lg:text-7xl xl:text-8xl" : "text-[40px] lg:text-8xl xl:text-9xl")}>
              {visual.plural}
            </span>
          </span>
        </div>
      </div>

      {/* Sous le héros : contrôles à gauche, choix et envoi à droite sur ordinateur */}
      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-x-16">
      <div>
      {/* Quantité */}
      <div className="mt-5 flex items-center gap-3">
        <div className={cn("flex h-16 w-[72px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-[14px] transition-colors duration-500", included ? "bg-chip text-chip-ink" : "bg-stone-100 text-soft")}>
          <span ref={chip} className="flex flex-col items-center" aria-live="polite">
            <input
              aria-label={`Quantité de ${visual.label} (${unitLabel(shown.unit, 2)})`}
              inputMode={shown.unit === "PIECES" ? "numeric" : "decimal"}
              value={draft ?? fmtNum(shown.qty)}
              onChange={(e) => typeQty(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={() => setDraft(null)}
              className="w-16 bg-transparent text-center text-2xl font-extrabold leading-none tracking-tight outline-none"
            />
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

      {/* Don ou vente */}
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full bg-stone-100 p-1 text-xs font-semibold" role="radiogroup" aria-label={`Don ou vente pour ${visual.label}`}>
          {(["DON", "VENTE"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={shown.mode === m}
              onClick={() => setMode(m)}
              className={cn("rounded-full px-4 py-1.5 transition-colors duration-300", shown.mode === m ? "bg-white text-ink shadow-[0_2px_6px_-2px_rgba(0,0,0,0.2)]" : "text-soft")}
            >
              {m === "DON" ? "Don gratuit" : "Vente"}
            </button>
          ))}
        </div>
        {shown.mode === "VENTE" && (
          <label className="flex items-center gap-2 text-xs text-soft">
            <span className="sr-only">Prix de vente pour {visual.label}</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={priceText[cat] ?? ""}
              onChange={(e) => setPrice(e.target.value)}
              aria-label={`Prix de vente pour ${visual.label}`}
              className="h-9 w-20 rounded-full border border-stone-300 bg-white px-3 text-right text-sm font-semibold text-ink focus:border-ink focus:outline-none focus-visible:outline-none"
            />
            {perUnit(shown.unit)}
            {shown.unitPriceCents ? <b className="font-semibold text-ink">= {formatEuros(lineTotalCents(shown.qty, shown.unitPriceCents))}</b> : null}
          </label>
        )}
      </div>
      {shown.mode === "VENTE" && <p className="mt-2 text-[11px] leading-relaxed text-mute">{CASH_NOTICE}</p>}

      </div>
      <div>
      {/* Vignettes */}
      <div className="mt-3 flex items-end gap-1 lg:mt-5 lg:gap-3">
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
      <div className="mt-8 space-y-4 lg:mt-6">
        {selected.length > 0 && <PhotoField value={photo} onChange={setPhoto} />}
        <p className="text-xs text-mute">
          {selected.length === 0 ? (
            "Choisissez une catégorie, ajustez la quantité, envoyez."
          ) : (
            selected.map((c, k) => (
              <span key={c}>
                {k > 0 && " · "}
                <b className="font-semibold text-ink">{PRODUCT_VISUALS[c].label}</b> {fmtQty(items[c]!)}
                {items[c]!.mode === "VENTE" ? ` (${items[c]!.unitPriceCents ? formatEuros(itemTotal(items[c]!)) : "prix à saisir"})` : " (don)"}
              </span>
            ))
          )}
        </p>
        {localError && <Alert variant="danger">{localError}</Alert>}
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
          Rien à remettre aujourd’hui
        </button>
        {current && (
          <button type="button" onClick={() => setEditing(false)} className="block w-full text-center text-xs text-mute hover:text-ink">
            Annuler la modification
          </button>
        )}
      </div>
      </div>
      </div>
    </div>
  );
}
