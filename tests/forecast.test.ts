import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/domain/time";
import { easterSunday, frenchHolidays, holidayName, isBridgeDay, isHolidayEve } from "@/lib/domain/holidays";
import { allocateHalfKg, backtest, forecast, predictWith, ridge, roundHalf, solveLinear, suggestCut, TARGET_MAE_KG, type Obs } from "@/lib/domain/forecast";

/** Générateur déterministe */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const WEEKDAY_BASE = [14, 12, 6, 7, 8, 9, 13]; // dim … sam

/** Série où les invendus dépendent du jour, de la pluie et de la température (bruit réglable) */
function series(days: number, start: string, noise: number, seed = 7): Obs[] {
  const r = rng(seed);
  const out: Obs[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
    const precipMm = r() < 0.35 ? Math.round(r() * 14 * 10) / 10 : 0;
    const tempMaxC = Math.round((12 + 7 * Math.sin(i / 9) + (r() - 0.5) * 4) * 10) / 10;
    const effect = -0.1 * precipMm + 0.04 * (tempMaxC - 12) * 5 * 0.5; // −0,1 kg par mm ; +0,1 kg par °C
    const kg = Math.max(0, WEEKDAY_BASE[wd] + effect + (r() - 0.5) * 2 * noise);
    out.push({ day, kg: Math.round(kg * 100) / 100, tempMaxC, precipMm });
  }
  return out;
}

describe("jours fériés", () => {
  it("calcule Pâques", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(easterSunday(2024)).toBe("2024-03-31");
  });
  it("liste les 11 fériés, dont les fériés mobiles", () => {
    const h = frenchHolidays(2026);
    expect(h.size).toBe(11);
    expect(holidayName("2026-04-06")).toBe("Lundi de Pâques");
    expect(holidayName("2026-05-14")).toBe("Ascension");
    expect(holidayName("2026-05-25")).toBe("Lundi de Pentecôte");
    expect(holidayName("2026-12-25")).toBe("Noël");
    expect(holidayName("2026-12-26")).toBeNull();
  });
  it("veilles et ponts", () => {
    expect(isHolidayEve("2026-12-24")).toBe(true);
    expect(isHolidayEve("2026-11-30")).toBe(false);
    expect(isBridgeDay("2026-05-15")).toBe(true); // vendredi après l'Ascension
    expect(isBridgeDay("2026-05-18")).toBe(false);
  });
});

describe("algèbre", () => {
  it("résout un système linéaire", () => {
    const x = solveLinear([[2, 1], [1, 3]], [5, 10]);
    expect(x[0]).toBeCloseTo(1, 6);
    expect(x[1]).toBeCloseTo(3, 6);
  });
  it("la régression ridge retrouve une relation linéaire", () => {
    const X = Array.from({ length: 40 }, (_, i) => [i / 10, Math.sin(i)]);
    const y = X.map(([a, b]) => 2 * a - 1.5 * b);
    const [b0, b1] = ridge(X, y, 1e-6);
    expect(b0).toBeCloseTo(2, 3);
    expect(b1).toBeCloseTo(-1.5, 3);
  });
});

describe("prévision des invendus", () => {
  it("atteint l'objectif de ±0,5 kg quand le signal est net ET que l'historique est long (≈ 6 mois)", () => {
    const obs = series(200, "2026-03-01", 0.35);
    const f = forecast(obs.slice(0, -1), obs.at(-1)!);
    expect(f.status).toBe("cible_atteinte");
    expect(f.model).toBe("meteo");
    expect(f.maeKg!).toBeLessThanOrEqual(TARGET_MAE_KG);
    expect(Math.abs(f.kgRounded! - obs.at(-1)!.kg)).toBeLessThanOrEqual(1);
    expect(f.gainPct!).toBeGreaterThan(30); // bien meilleur que « refaire la semaine dernière »

    // Même jour, mais avec de la pluie prévue : la prévision baisse et la pluie est expliquée
    const dry = forecast(obs.slice(0, -1), { ...obs.at(-1)!, precipMm: 0 });
    const wet = forecast(obs.slice(0, -1), { ...obs.at(-1)!, precipMm: 12 });
    expect(wet.kg!).toBeLessThan(dry.kg! - 0.6);
    const rain = wet.drivers.find((d) => d.label === "Pluie prévue");
    expect(rain?.kg).toBeLessThan(-0.6);
  });

  it("avec peu de recul (≈ 2 mois), l'objectif n'est PAS annoncé comme atteint, même sur des données propres", () => {
    const obs = series(70, "2026-09-01", 0.35);
    const f = forecast(obs.slice(0, -1), obs.at(-1)!);
    expect(f.status).toBe("en_progression");
    expect(f.maeKg!).toBeGreaterThan(TARGET_MAE_KG);
    expect(f.maeKg!).toBeLessThan(1); // mais déjà bien meilleur que la simple répétition
    expect(f.gainPct!).toBeGreaterThan(20);
  });

  it("la météo améliore réellement le modèle quand elle compte", () => {
    const obs = series(70, "2026-09-01", 0.2);
    const bt = backtest(obs.slice(0, -1));
    expect(bt.mae.meteo!).toBeLessThan(bt.mae.semaine! * 0.7);
  });

  it("reste honnête quand les données sont très bruitées : l'erreur affichée est l'erreur réelle", () => {
    const obs = series(60, "2026-09-01", 4);
    const f = forecast(obs.slice(0, -1), obs.at(-1)!);
    expect(f.status).toBe("en_progression");
    expect(f.maeKg!).toBeGreaterThan(TARGET_MAE_KG);
    expect(f.p80Kg!).toBeGreaterThan(f.maeKg! * 0.8);
    expect(f.highKg! - f.lowKg!).toBeGreaterThan(1);
  });

  it("refuse de prévoir avec trop peu d'historique", () => {
    const obs = series(10, "2026-09-01", 0.3);
    const f = forecast(obs, { day: addDays("2026-09-01", 10) });
    expect(f.status).toBe("insuffisant");
    expect(f.kgRounded).toBeNull();
    expect(f.missingDays).toBe(4);
  });

  it("n'utilise jamais l'avenir : changer le jour prédit ne change pas la prévision", () => {
    const obs = series(50, "2026-09-01", 0.5);
    const history = obs.slice(0, 40);
    const a = predictWith("meteo", history, { ...obs[40], tempMaxC: 15, precipMm: 0 });
    const tampered = obs.map((o, i) => (i >= 40 ? { ...o, kg: o.kg + 50 } : o)).slice(0, 40);
    const b = predictWith("meteo", tampered, { ...obs[40], tempMaxC: 15, precipMm: 0 });
    expect(b!.kg).toBeCloseTo(a!.kg, 10);
  });

  it("tolère l'absence de météo (repli sur les habitudes)", () => {
    const obs = series(50, "2026-09-01", 0.4).map((o) => ({ ...o, tempMaxC: null, precipMm: null }));
    const f = forecast(obs.slice(0, -1), { day: obs.at(-1)!.day });
    expect(f.kgRounded).not.toBeNull();
    expect(f.model).not.toBe("meteo");
  });

  it("la prévision est un multiple de 0,5 kg et jamais négative", () => {
    const obs = series(50, "2026-09-01", 0.4);
    const f = forecast(obs.slice(0, -1), obs.at(-1)!);
    expect(f.kgRounded! * 2).toBe(Math.round(f.kgRounded! * 2));
    expect(f.lowKg!).toBeGreaterThanOrEqual(0);
    expect(roundHalf(3.74)).toBe(3.5);
    expect(roundHalf(3.76)).toBe(4);
  });
});

describe("aides à la décision", () => {
  it("répartit par catégorie en gardant exactement le total", () => {
    const parts = allocateHalfKg(9, { PAIN: 0.55, VIENNOISERIE: 0.3, PATISSERIE: 0.15 });
    const sum = Object.values(parts).reduce((s, v) => s + (v as number), 0);
    expect(sum).toBe(9);
    expect(parts.PAIN! * 2).toBe(Math.round(parts.PAIN! * 2));
    expect(allocateHalfKg(0, { PAIN: 1 })).toEqual({});
  });
  it("suggère une réduction prudente, jamais supérieure à 80 % de l'excédent", () => {
    expect(suggestCut(10)).toBe(7.5);
    expect(suggestCut(0.5)).toBe(0);
    expect(suggestCut(2)).toBe(1);
    expect(suggestCut(0)).toBe(0);
  });
});
