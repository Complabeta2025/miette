"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { CATEGORIES, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { PRODUCT_VISUALS, plateImgProps } from "@/lib/products";
import { cn } from "@/lib/utils";

/**
 * Éléments visuels d'origine de l'écran « Ce soir », partagés par la déclaration du soir et la publication d'un panier :
 * assiette qui tourne, héros animé par catégorie, vignettes, quantité (chiffre qui défile, − / +, kg / pièces).
 */
const EASE = "cubic-bezier(.22,1,.36,1)";

/** Assiette qui tourne lentement ; l'ombre reste fixe */
export function Plate({ src, className }: { src: string; className?: string }) {
  return (
    <div className={cn("drop-shadow-[0_26px_24px_rgba(60,38,15,0.22)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...plateImgProps(src)} alt="" className="plate-spin h-full w-full object-contain" />
    </div>
  );
}

/** Héros : grande assiette et titre de la catégorie, avec les transitions d'origine à chaque changement */
export function CategoryHero({ cur, dir, side }: { cur: number; dir: number; side: React.ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const titles = useRef<HTMLDivElement>(null);
  const prev = useRef<number | null>(null);
  const dirRef = useRef(dir);
  dirRef.current = dir;
  const visual = PRODUCT_VISUALS[CATEGORIES[cur]];

  useLayoutEffect(() => {
    const host = stage.current;
    if (!host) return;
    const d = dirRef.current;
    host.querySelectorAll<HTMLElement>("[data-plate]").forEach((el) => {
      const i = Number(el.dataset.plate);
      if (i === cur) {
        el.style.visibility = "visible";
        if (prev.current !== null && prev.current !== cur) {
          el.animate(
            [
              { transform: `translate(${d * 170}px,-150px) rotate(${d * 80}deg) scale(.72)`, opacity: 0, filter: "blur(3px)" },
              { transform: "none", opacity: 1, filter: "blur(0)" },
            ],
            { duration: 1100, easing: EASE, fill: "backwards" },
          );
        }
      } else if (i === prev.current) {
        el.animate(
          [
            { transform: "none", opacity: 1, filter: "blur(0)" },
            { transform: `translate(${-d * 150}px,70px) rotate(${-d * 70}deg) scale(.82)`, opacity: 0, filter: "blur(3px)" },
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
  }, [cur]);

  return (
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
  );
}

/** Vignettes de catégories (flèches, assiette miniature, pastille « choisi ») */
export function CategoryThumbs({
  cur,
  onGo,
  checked,
  describe,
}: {
  cur: number;
  onGo: (index: number, direction: number) => void;
  checked: (c: CategoryCode) => boolean;
  /** Complément d'étiquette accessible (ex. « 2 kg ») */
  describe?: (c: CategoryCode) => string | null;
}) {
  return (
    <div className="mt-3 flex items-end gap-1 lg:mt-5 lg:gap-3">
      <button type="button" aria-label="Catégorie précédente" onClick={() => onGo((cur + 3) % 4, -1)} className="flex h-12 w-7 items-center justify-center text-ink">
        ←
      </button>
      {CATEGORIES.map((c, i) => {
        const extra = describe?.(c);
        return (
          <button
            key={c}
            type="button"
            onClick={() => onGo(i, i > cur ? 1 : -1)}
            aria-label={`${PRODUCT_VISUALS[c].label}${extra ? ` (${extra})` : ""}`}
            aria-current={i === cur}
            className={cn("relative flex flex-1 flex-col items-center gap-2 text-[11px] transition-colors duration-300", i === cur ? "font-semibold text-ink" : "text-mute")}
          >
            <span className={cn("absolute right-[calc(50%-30px)] top-[-6px] z-10 flex h-4 w-4 items-center justify-center rounded-full bg-ok text-white shadow-[0_0_0_2px_#fff] transition-transform duration-500 ease-[var(--ease-soft)]", checked(c) ? "scale-100" : "scale-0")} aria-hidden>
              <Check className="h-2.5 w-2.5" />
            </span>
            <span className={cn("block h-[50px] w-[50px] rounded-full transition-[transform,box-shadow] duration-500 ease-[var(--ease-soft)]", i === cur && "-translate-y-1.5 scale-110 shadow-[0_0_0_2px_#fff,0_0_0_3px_var(--color-ink)]")}>
              <Plate src={PRODUCT_VISUALS[c].image} className="h-full w-full" />
            </span>
            {PRODUCT_VISUALS[c].label}
          </button>
        );
      })}
      <button type="button" aria-label="Catégorie suivante" onClick={() => onGo((cur + 1) % 4, 1)} className="flex h-12 w-7 items-center justify-center text-ink">
        →
      </button>
    </div>
  );
}

const fmtNum = (n: number) => n.toLocaleString("fr-FR");
export const unitLabel = (u: UnitCode, n: number) => (u === "KG" ? "kg" : n > 1 ? "pièces" : "pièce");
const step = (u: UnitCode) => (u === "KG" ? 0.5 : 1);

/** Quantité : chiffre modifiable au clavier (il défile quand il change), − / +, kg ou pièces, ajouter / retirer */
export function QuantityStepper({
  catKey,
  label,
  qty,
  unit,
  included,
  onQty,
  onUnit,
  onToggle,
}: {
  catKey: string;
  label: string;
  qty: number;
  unit: UnitCode;
  included: boolean;
  onQty: (qty: number) => void;
  onUnit: (unit: UnitCode) => void;
  onToggle: () => void;
}) {
  const [draftState, setDraftState] = useState<{ key: string; text: string } | null>(null);
  const draft = draftState && draftState.key === catKey ? draftState.text : null;
  const chip = useRef<HTMLSpanElement>(null);
  const lastKey = useRef("");
  const dir = useRef(1);

  // Défilement du chiffre quand la quantité change
  useLayoutEffect(() => {
    const key = `${catKey}:${qty}:${unit}`;
    if (lastKey.current && lastKey.current !== key && chip.current) {
      chip.current.animate([{ transform: `translateY(${dir.current * 55}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 550, easing: EASE });
    }
    lastKey.current = key;
  }, [catKey, qty, unit]);

  function bump(d: number) {
    dir.current = d;
    setDraftState(null);
    onQty(Math.max(step(unit), Math.round((qty + d * step(unit)) * 10) / 10));
  }
  /** Saisie au clavier : pièces en nombre entier, kilos au dixième */
  function type(raw: string) {
    const clean = unit === "PIECES" ? raw.replace(/\D/g, "") : raw.replace(/[^\d,.]/g, "");
    setDraftState({ key: catKey, text: clean });
    const v = Number(clean.replace(",", "."));
    if (clean === "" || !Number.isFinite(v) || v <= 0) return;
    onQty(Math.min(unit === "PIECES" ? Math.round(v) : Math.round(v * 10) / 10, 500));
  }

  return (
    <div className="mt-5 flex items-center gap-3">
      <div className={cn("flex h-16 w-[72px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-[14px] transition-colors duration-500", included ? "bg-chip text-chip-ink" : "bg-stone-100 text-soft")}>
        <span ref={chip} className="flex flex-col items-center" aria-live="polite">
          <input
            aria-label={`Quantité de ${label} (${unitLabel(unit, 2)})`}
            inputMode={unit === "PIECES" ? "numeric" : "decimal"}
            value={draft ?? fmtNum(qty)}
            onChange={(e) => type(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => setDraftState(null)}
            className="w-16 bg-transparent text-center text-2xl font-extrabold leading-none tracking-tight outline-none"
          />
          <span className="mt-1 text-[10px] font-semibold">{unitLabel(unit, qty)}</span>
        </span>
      </div>
      <button type="button" onClick={() => bump(-1)} aria-label={`Moins de ${label}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-lg text-ink transition-transform duration-300 active:scale-90">
        −
      </button>
      <button type="button" onClick={() => bump(1)} aria-label={`Plus de ${label}`} className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-lg text-ink transition-transform duration-300 active:scale-90">
        +
      </button>
      <div className="ml-auto flex flex-col items-end gap-2">
        <div className="flex gap-4 text-xs font-semibold" role="radiogroup" aria-label={`Unité pour ${label}`}>
          {(["KG", "PIECES"] as const).map((u) => (
            <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => onUnit(u)} className={cn("border-b-[1.5px] pb-1 transition-colors duration-300", unit === u ? "border-ink text-ink" : "border-transparent text-mute")}>
              {u === "KG" ? "kg" : "pièces"}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={included} title={included ? "Cliquer pour retirer de la sélection" : "Ajouter à la sélection"} onClick={onToggle} className={cn("flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors duration-300", included ? "bg-ok text-white" : "border border-stone-300 text-ink")}>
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
  );
}
