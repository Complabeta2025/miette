"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { plateImgProps } from "@/lib/products";

export interface Slide {
  image: string;
  bold: string;
  light: string;
}

const EASE = "cubic-bezier(.22,1,.36,1)";

/**
 * Assiettes qui défilent : l'assiette sortante part en tournant, la suivante arrive
 * du coin supérieur droit ; les titres glissent sous un masque.
 */
export function PlateCarousel({ slides, interval = 3200, className }: { slides: Slide[]; interval?: number; className?: string }) {
  const [index, setIndex] = useState(0);
  const prev = useRef<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const titles = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), interval);
    return () => clearInterval(t);
  }, [slides.length, interval]);

  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const plates = host.querySelectorAll<HTMLElement>("[data-plate]");
    plates.forEach((el) => {
      const i = Number(el.dataset.plate);
      if (i === index) {
        el.style.visibility = "visible";
        if (prev.current !== null) {
          el.animate(
            [
              { transform: "translate(170px,-150px) rotate(80deg) scale(.72)", opacity: 0, filter: "blur(3px)" },
              { transform: "none", opacity: 1, filter: "blur(0)" },
            ],
            { duration: 1150, easing: EASE, fill: "backwards" },
          );
        }
      } else if (i === prev.current) {
        el.animate(
          [
            { transform: "none", opacity: 1, filter: "blur(0)" },
            { transform: "translate(-150px,70px) rotate(-70deg) scale(.82)", opacity: 0, filter: "blur(3px)" },
          ],
          { duration: 1000, easing: EASE, fill: "forwards" },
        ).onfinish = () => {
          el.style.visibility = "hidden";
        };
      } else {
        el.style.visibility = "hidden";
      }
    });
    if (prev.current !== null && titles.current) {
      titles.current.querySelectorAll<HTMLElement>("[data-line]").forEach((el, k) => {
        el.animate([{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], { duration: 800, delay: k * 80, easing: EASE, fill: "backwards" });
      });
    }
    prev.current = index;
  }, [index]);

  // Les assiettes suivantes ne sont chargées qu'une fois la première affichée (LCP) : pas de concurrence sur le réseau
  const [rest, setRest] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setRest(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const s = slides[index];
  return (
    <div className={cn("relative", className)}>
      <div ref={titles} className="absolute left-0 top-[40%] z-10 w-[55%] lg:top-1/2 lg:-translate-y-1/2" aria-live="polite">
        <span className="block overflow-hidden">
          <span data-line className="block text-[26px] font-extrabold uppercase leading-none tracking-tight text-ink lg:text-6xl xl:text-7xl">{s.bold}</span>
        </span>
        <span className="block overflow-hidden">
          <span data-line className="block pt-1 text-base font-light uppercase tracking-wide text-ink lg:pt-2 lg:text-2xl">{s.light}</span>
        </span>
      </div>
      <div ref={stage} className="pointer-events-none absolute right-[-26px] top-0 aspect-square w-[62%] max-w-[260px] lg:right-[-40px] lg:top-1/2 lg:w-[62%] lg:max-w-[560px] lg:-translate-y-1/2" aria-hidden>
        {slides.map((sl, i) => (
          <div key={sl.image} data-plate={i} className="absolute inset-0 drop-shadow-[0_24px_22px_rgba(60,38,15,0.22)]" style={{ visibility: i === 0 ? "visible" : "hidden" }}>
            {i === 0 || rest ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...plateImgProps(sl.image)}
                alt=""
                fetchPriority={i === 0 ? "high" : "low"}
                loading={i === 0 ? "eager" : "lazy"}
                className="plate-spin h-full w-full object-contain"
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
