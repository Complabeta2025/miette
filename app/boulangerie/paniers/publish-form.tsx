"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { BasketRow } from "@/components/baskets/basket-row";
import { Label, LineInput } from "@/components/ui/input";
import { CategoryHero, CategoryThumbs, QuantityStepper } from "@/components/brand/category-hero";
import { CATEGORIES, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { PRODUCT_VISUALS } from "@/lib/products";
import { composeBasket } from "@/lib/domain/baskets";
import { BASKET_CASH_NOTICE, formatEuros, parseEuros } from "@/lib/domain/pricing";
import { publishBasketAction, updateBasketAction, type BasketResult } from "@/app/paniers/actions";
import { cn } from "@/lib/utils";

type Line = { qty: number; unit: UnitCode };
type Mode = "DON" | "VENTE";

export interface PublishBasketFormProps {
  weekdayLabel: string;
  windowStart: string;
  windowEnd: string;
  /** Jours proposés pour le retrait (Paris) et jour présélectionné */
  days: { value: string; label: string }[];
  defaultDay: string;
  /** Modification d'un panier existant : valeurs préremplies, enregistrées sur le même panier */
  edit?: { id: string; title: string; items: Partial<Record<CategoryCode, Line>>; mode: Mode; priceText: string; day: string; start: string; end: string; name: string; note: string };
}

const fmtNum = (n: number) => n.toLocaleString("fr-FR");
const fmtLine = (l: Line) => `${fmtNum(l.qty)} ${l.unit === "KG" ? "kg" : l.qty > 1 ? "pièces" : "pièce"}`;
const hm = (t: string) => t.replace(":", " h ");
const defaultLine = (c: CategoryCode): Line => ({ qty: c === "PAIN" ? 2 : 1, unit: c === "PAIN" || c === "AUTRE" ? "KG" : "PIECES" });

/**
 * Publication d'un panier d'invendus, sur la base de l'écran « Ce soir » d'origine :
 * héros animé par catégorie, quantité, vignettes, don ou vente, bouton d'envoi arrondi.
 * Elle ajoute le créneau de retrait ; le service de paniers (`publishBasketAction`) est inchangé.
 */
export function PublishBasketForm({ weekdayLabel, windowStart, windowEnd, days, defaultDay, edit }: PublishBasketFormProps) {
  const [state, action] = useActionState<BasketResult | null, FormData>(edit ? updateBasketAction.bind(null, edit.id) : publishBasketAction, null);
  const [pending, startTransition] = useTransition();
  const [items, setItems] = useState<Partial<Record<CategoryCode, Line>>>(edit?.items ?? {});
  const [cur, setCur] = useState(0);
  const [mode, setMode] = useState<Mode>(edit?.mode ?? "DON");
  const [priceText, setPriceText] = useState(edit?.priceText ?? "");
  const [day, setDay] = useState(edit?.day ?? defaultDay);
  const [start, setStart] = useState(edit?.start ?? windowStart);
  const [end, setEnd] = useState(edit?.end ?? windowEnd);
  const [name, setName] = useState(edit?.name ?? "");
  const [note, setNote] = useState(edit?.note ?? "");
  const [seen, setSeen] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const dir = useRef(1);

  const cat = CATEGORIES[cur];
  const visual = PRODUCT_VISUALS[cat];
  const shown = items[cat] ?? defaultLine(cat);
  const selected = CATEGORIES.filter((c) => items[c]);
  const included = !!items[cat];
  const priceCents = parseEuros(priceText);

  // Panier confirmé par le serveur : on le montre aussitôt, à la place du formulaire
  const created = state?.ok && state.basket && state.basket.id !== seen ? state.basket : null;
  useEffect(() => {
    if (created) panelRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [created]);

  useEffect(() => {
    if (state?.ok && !edit) {
      setItems({});
      setName("");
      setNote("");
      setMode("DON");
      setPriceText("");
    }
  }, [state, edit]);

  const go = (i: number, d: number) => {
    if (i === cur) return;
    dir.current = d;
    setCur(i);
  };
  const patch = (p: Partial<Line>) => setItems((prev) => ({ ...prev, [cat]: { ...(prev[cat] ?? defaultLine(cat)), ...p } }));
  const toggle = () =>
    setItems((prev) => {
      const next = { ...prev };
      if (next[cat]) delete next[cat];
      else next[cat] = defaultLine(cat);
      return next;
    });

  function publish() {
    if (selected.length === 0) return setLocalError("Ajoutez au moins un produit au panier.");
    if (mode === "VENTE" && !(priceCents && priceCents > 0)) return setLocalError("Indiquez le prix du panier.");
    if (!start || !end || start >= end) return setLocalError("La fin du retrait doit venir après le début.");
    setLocalError(null);
    const { title, contents, quantity } = composeBasket(selected.map((c) => ({ category: c, ...items[c]! })), name, note);
    const fd = new FormData();
    fd.set("title", title);
    fd.set("contents", contents);
    fd.set("quantity", quantity);
    fd.set("price", mode === "VENTE" && priceCents ? (priceCents / 100).toFixed(2) : "0");
    fd.set("pickupStart", `${day}T${start}`);
    fd.set("pickupEnd", `${day}T${end}`);
    startTransition(() => action(fd));
  }

  if (created) {
    return (
      <div ref={panelRef} className="scroll-mt-28 space-y-6" role="status">
        <h1 className="sr-only">{edit ? "Panier modifié" : "Panier publié"}</h1>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute first-letter:uppercase">{weekdayLabel}</p>
        <Alert variant="success">{state?.message}</Alert>
        <BasketRow basket={{ ...created }} />
        <div className="flex flex-wrap gap-3 pt-2">
          {edit ? (
            <Link href="/boulangerie/paniers" className={buttonVariants({ size: "lg" })}>Terminer</Link>
          ) : (
            <button type="button" onClick={() => setSeen(created.id)} className={buttonVariants({ size: "lg" })}>Publier un autre panier</button>
          )}
          <a href="#mes-paniers" className={buttonVariants({ variant: "outline", size: "lg" })}>Voir le panier</a>
        </div>
      </div>
    );
  }

  const pill = "h-9 rounded-full border border-stone-300 bg-white px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none focus-visible:outline-none";

  return (
    <div>
      <h1 className="sr-only">Publier un panier</h1>
      <CategoryHero
        cur={cur}
        dir={dir.current}
        side={
          <div className="w-[38%] min-w-[128px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute first-letter:uppercase">{weekdayLabel}</p>
            <p className="mt-2.5 text-xs leading-relaxed text-soft">
              Publiez un panier d’invendus.
              <br />
              Retrait habituel&nbsp;: {hm(windowStart)}–{hm(windowEnd)}.
            </p>
          </div>
        }
      />

      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-x-16">
        <div>
          <QuantityStepper catKey={cat} label={visual.label} qty={shown.qty} unit={shown.unit} included={included} onQty={(qty) => patch({ qty })} onUnit={(unit) => patch({ unit, qty: unit === "KG" ? 1 : 5 })} onToggle={toggle} />
          <p className="mt-4 min-h-10 text-xs leading-relaxed text-soft">{visual.desc}</p>

          {/* Don ou vente : prix du panier entier */}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <div className="flex rounded-full bg-stone-100 p-1 text-xs font-semibold" role="radiogroup" aria-label="Don ou vente du panier">
              {(["DON", "VENTE"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => {
                    setLocalError(null);
                    setMode(m);
                  }}
                  className={cn("rounded-full px-4 py-1.5 transition-colors duration-300", mode === m ? "bg-white text-ink shadow-[0_2px_6px_-2px_rgba(0,0,0,0.2)]" : "text-soft")}
                >
                  {m === "DON" ? "Don gratuit" : "Vente"}
                </button>
              ))}
            </div>
            {mode === "VENTE" && (
              <label className="flex items-center gap-2 text-xs text-soft">
                <span className="sr-only">Prix du panier en euros</span>
                <input
                  inputMode="decimal"
                  placeholder="0,00"
                  value={priceText}
                  onChange={(e) => {
                    setLocalError(null);
                    setPriceText(e.target.value);
                  }}
                  aria-label="Prix du panier en euros"
                  className="h-9 w-20 rounded-full border border-stone-300 bg-white px-3 text-right text-sm font-semibold text-ink focus:border-ink focus:outline-none focus-visible:outline-none"
                />
                € le panier
                {priceCents ? <b className="font-semibold text-ink">= {formatEuros(priceCents)}</b> : null}
              </label>
            )}
          </div>
          {mode === "VENTE" && <p className="mt-2 text-[11px] leading-relaxed text-mute">{BASKET_CASH_NOTICE}</p>}

          {/* Créneau de retrait */}
          <fieldset className="mb-6 mt-7 lg:mb-0">
            <legend className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Créneau de retrait (heure de Paris)</legend>
            <div className="mt-3 space-y-3">
              <div className="flex rounded-full bg-stone-100 p-1 text-xs font-semibold sm:inline-flex" role="radiogroup" aria-label="Jour du retrait">
                {days.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    role="radio"
                    aria-checked={day === d.value}
                    onClick={() => setDay(d.value)}
                    className={cn("flex-1 rounded-full px-4 py-1.5 transition-colors duration-300 sm:flex-none", day === d.value ? "bg-white text-ink shadow-[0_2px_6px_-2px_rgba(0,0,0,0.2)]" : "text-soft")}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-5">
                <label className="flex flex-col gap-1.5 text-xs text-soft">
                  Début du retrait
                  <input type="time" value={start} onChange={(e) => setStart(e.target.value)} required className={pill} />
                </label>
                <label className="flex flex-col gap-1.5 text-xs text-soft">
                  Fin du retrait
                  <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} required className={pill} />
                </label>
              </div>
            </div>
          </fieldset>
        </div>

        <div>
          <CategoryThumbs cur={cur} onGo={go} checked={(c) => !!items[c]} describe={(c) => (items[c] ? fmtLine(items[c]!) : null)} />

          <div className="mt-8 space-y-4 lg:mt-6">
            <div>
              <Label htmlFor="basket-name">Nom du panier (facultatif)</Label>
              <LineInput id="basket-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="ex. Panier du soir" />
            </div>
            <div>
              <Label htmlFor="basket-note">Informations utiles au retrait (facultatif)</Label>
              <LineInput id="basket-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="ex. à retirer au comptoir" />
            </div>
            <p className="text-xs text-mute">
              {selected.length === 0 ? (
                "Choisissez une catégorie, ajustez la quantité, publiez."
              ) : (
                selected.map((c, k) => (
                  <span key={c}>
                    {k > 0 && " · "}
                    <b className="font-semibold text-ink">{PRODUCT_VISUALS[c].label}</b> {fmtLine(items[c]!)}
                  </span>
                ))
              )}
              {selected.length > 0 && <> — {mode === "VENTE" ? (priceCents ? formatEuros(priceCents) : "prix à saisir") : "don gratuit"}</>}
            </p>
            {state && !state.ok && <Alert variant="danger">{state.message}</Alert>}
            {localError && <Alert variant="danger">{localError}</Alert>}
            <button
              type="button"
              disabled={pending || selected.length === 0}
              onClick={publish}
              className="flex h-14 w-full items-center justify-between rounded-full bg-ink pl-6 pr-2 text-[15px] font-semibold text-white transition-[transform,opacity] duration-300 active:scale-[0.98] disabled:opacity-40"
            >
              {pending ? (edit ? "Enregistrement…" : "Publication…") : edit ? "Enregistrer les modifications" : "Publier le panier"}
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-ink">{selected.length}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
