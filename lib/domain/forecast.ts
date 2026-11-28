/**
 * Prévision des invendus d'une boulangerie (kg par jour).
 *
 * Trois modèles de complexité croissante, mis en concurrence par rétro-test « pas à pas »
 * (on prédit chaque jour récent en n'utilisant que ce qui précède) ; on garde celui qui se
 * trompe le moins. L'erreur annoncée à l'utilisateur est l'erreur RÉELLEMENT constatée, jamais
 * une promesse :
 *
 *  - « semaine »  : moyenne pondérée des mêmes jours de semaine récents (le lundi ressemble aux lundis)
 *  - « tendance » : idem, corrigé par la tendance des dernières semaines (amortie)
 *  - « météo »    : tendance + correction apprise (régression ridge) sur la température, la pluie,
 *                   les jours fériés, leurs veilles et les ponts
 *
 * Aucune dépendance externe, aucun appel réseau : tout est déterministe et testable.
 */
import { weekdayOfDay } from "./time";
import { isBridgeDay, isHoliday, isHolidayEve } from "./holidays";

/** Objectif de précision : erreur moyenne d'au plus 0,5 kg */
export const TARGET_MAE_KG = 0.5;
/** Jours d'historique minimum avant de proposer une prévision */
export const MIN_DAYS = 14;
/** Jours de rétro-test minimum pour pouvoir affirmer que l'objectif est atteint */
export const MIN_BACKTEST_DAYS = 7;

export type ModelName = "semaine" | "tendance" | "meteo";
const SIMPLEST_FIRST: ModelName[] = ["semaine", "tendance", "meteo"];

export const MODEL_LABELS: Record<ModelName, string> = {
  semaine: "Habitudes de la semaine",
  tendance: "Habitudes et tendance récente",
  meteo: "Habitudes, tendance, météo et jours fériés",
};

export interface DayContext {
  day: string;
  tempMaxC?: number | null;
  precipMm?: number | null;
}
export interface Obs extends DayContext {
  kg: number;
}

export interface Driver {
  label: string;
  /** Effet sur la prévision, en kg (signé) ; `null` pour le niveau de départ */
  kg: number | null;
}

export const roundHalf = (x: number) => Math.round(x * 2) / 2;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

// ---------- Niveau habituel et tendance ----------

/** Niveau habituel pour ce jour de semaine (pondération décroissante des 6 derniers mêmes jours) */
export function weekdayLevel(history: Obs[], day: string): number | null {
  const wd = weekdayOfDay(day);
  const same = history.filter((o) => weekdayOfDay(o.day) === wd).slice(-6).reverse();
  if (same.length >= 2) {
    let w = 1;
    let sw = 0;
    let s = 0;
    for (const o of same) {
      s += o.kg * w;
      sw += w;
      w *= 0.6;
    }
    return s / sw;
  }
  const recent = history.slice(-14);
  return recent.length ? mean(recent.map((o) => o.kg)) : null;
}

/** Tendance amortie : 7 derniers jours comparés aux 3 semaines précédentes (bornée à −20 % / +25 %) */
export function trendFactor(history: Obs[]): number {
  if (history.length < 14) return 1;
  const recent = mean(history.slice(-7).map((o) => o.kg));
  const prior = mean(history.slice(-28, -7).map((o) => o.kg));
  if (prior < 0.5) return 1;
  return 1 + (clamp(recent / prior, 0.8, 1.25) - 1) * 0.4;
}

function trendBase(history: Obs[], day: string): number | null {
  const level = weekdayLevel(history, day);
  return level === null ? null : level * trendFactor(history);
}

// ---------- Correction météo et calendrier (régression ridge) ----------

const FEATURE_COUNT = 5;

/** [température, pluie, férié, veille de férié, pont] — une valeur manquante vaut 0 (neutre) */
export function featureVector(ctx: DayContext, tempRef: number): number[] {
  return [
    ctx.tempMaxC == null ? 0 : clamp((ctx.tempMaxC - tempRef) / 5, -3, 3),
    ctx.precipMm == null ? 0 : Math.min(Math.max(ctx.precipMm, 0), 20) / 5,
    isHoliday(ctx.day) ? 1 : 0,
    isHolidayEve(ctx.day) ? 1 : 0,
    isBridgeDay(ctx.day) ? 1 : 0,
  ];
}

/** Résout A·x = b (élimination de Gauss avec pivot partiel) — systèmes minuscules uniquement */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-12) continue;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row) => row[n]);
}

/** Régression ridge sans ordonnée : (XᵀX + λI)β = Xᵀy */
export function ridge(X: number[][], y: number[], lambda: number): number[] {
  const p = X[0].length;
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? lambda : 0)));
  const b = new Array<number>(p).fill(0);
  for (let r = 0; r < X.length; r++) {
    for (let i = 0; i < p; i++) {
      b[i] += X[r][i] * y[r];
      for (let j = 0; j < p; j++) A[i][j] += X[r][i] * X[r][j];
    }
  }
  return solveLinear(A, b);
}

interface ResidualModel {
  beta: number[];
  tempRef: number;
}

/** Apprend l'écart entre la réalité et le modèle « tendance » (chaque jour prédit sans connaître l'avenir) */
export function fitResidualModel(history: Obs[]): ResidualModel | null {
  const temps = history.filter((o) => o.tempMaxC != null).map((o) => o.tempMaxC as number);
  const tempRef = temps.length ? mean(temps) : 12;
  const X: number[][] = [];
  const y: number[] = [];
  for (let j = 8; j < history.length; j++) {
    const base = trendBase(history.slice(0, j), history[j].day);
    if (base === null) continue;
    X.push(featureVector(history[j], tempRef));
    y.push(history[j].kg - base);
  }
  if (X.length < 12) return null;
  return { beta: ridge(X, y, 2), tempRef };
}

// ---------- Prédiction ----------

export interface Prediction {
  kg: number;
  drivers: Driver[];
}

export function predictWith(model: ModelName, history: Obs[], ctx: DayContext): Prediction | null {
  const level = weekdayLevel(history, ctx.day);
  if (level === null) return null;
  const drivers: Driver[] = [{ label: "Niveau habituel pour ce jour de la semaine", kg: null }];
  if (model === "semaine") return { kg: Math.max(0, level), drivers };

  const trended = level * trendFactor(history);
  const trendKg = trended - level;
  if (Math.abs(trendKg) >= 0.05) drivers.push({ label: trendKg < 0 ? "Tendance récente à la baisse" : "Tendance récente à la hausse", kg: trendKg });
  if (model === "tendance") return { kg: Math.max(0, trended), drivers: drivers };

  const fit = fitResidualModel(history);
  if (!fit) return null;
  const x = featureVector(ctx, fit.tempRef);
  const b = fit.beta;
  const groups: [string, number][] = [
    [(b[0] * x[0] >= 0 ? "Température plus douce que d’habitude" : "Température plus fraîche que d’habitude"), b[0] * x[0]],
    ["Pluie prévue", b[1] * x[1]],
    ["Jour férié, veille de férié ou pont", b[2] * x[2] + b[3] * x[3] + b[4] * x[4]],
  ];
  let total = trended;
  for (const [label, kg] of groups) {
    total += kg;
    if (Math.abs(kg) >= 0.05) drivers.push({ label, kg });
  }
  return { kg: Math.max(0, total), drivers };
}

// ---------- Rétro-test pas à pas ----------

export interface BacktestResult {
  days: number;
  mae: Record<ModelName, number | null>;
  /** Référence naïve : refaire exactement le même jour de la semaine dernière */
  naiveMae: number | null;
  errors: Record<ModelName, number[]>;
  bias: Record<ModelName, number | null>;
}

/**
 * Rejoue les derniers jours : chaque jour est prédit avec les seules données qui le précèdent.
 * `obs` doit être trié par date croissante.
 */
export function backtest(obs: Obs[], maxDays = 14): BacktestResult {
  const k = Math.max(0, Math.min(maxDays, obs.length - 10));
  const errors: Record<ModelName, number[]> = { semaine: [], tendance: [], meteo: [] };
  const signed: Record<ModelName, number[]> = { semaine: [], tendance: [], meteo: [] };
  const naive: number[] = [];
  for (let i = obs.length - k; i < obs.length; i++) {
    const history = obs.slice(0, i);
    for (const m of SIMPLEST_FIRST) {
      const p = predictWith(m, history, obs[i]);
      if (!p) continue;
      errors[m].push(Math.abs(p.kg - obs[i].kg));
      signed[m].push(p.kg - obs[i].kg);
    }
    const lastWeek = history.filter((o) => weekdayOfDay(o.day) === weekdayOfDay(obs[i].day)).at(-1);
    if (lastWeek) naive.push(Math.abs(lastWeek.kg - obs[i].kg));
  }
  const avg = (a: number[], need: number) => (a.length >= need ? mean(a) : null);
  const need = Math.max(1, Math.min(k, 4));
  return {
    days: k,
    errors,
    mae: { semaine: avg(errors.semaine, need), tendance: avg(errors.tendance, need), meteo: avg(errors.meteo, need) },
    bias: { semaine: avg(signed.semaine, need), tendance: avg(signed.tendance, need), meteo: avg(signed.meteo, need) },
    naiveMae: avg(naive, need),
  };
}

// ---------- Prévision complète ----------

export type ForecastStatus = "insuffisant" | "cible_atteinte" | "en_progression";

export interface ForecastResult {
  status: ForecastStatus;
  /** Jours d'historique encore nécessaires (statut « insuffisant ») */
  missingDays: number;
  day: string;
  model: ModelName | null;
  /** Prévision brute et arrondie au demi-kilo (précision utile en boulangerie) */
  kg: number | null;
  kgRounded: number | null;
  /** Erreur moyenne constatée par rétro-test, en kg */
  maeKg: number | null;
  /** 8 fois sur 10, l'erreur constatée est inférieure à cette valeur */
  p80Kg: number | null;
  lowKg: number | null;
  highKg: number | null;
  backtestDays: number;
  naiveMaeKg: number | null;
  /** Gain par rapport à « refaire la semaine dernière », en % (positif = meilleur) */
  gainPct: number | null;
  biasKg: number | null;
  drivers: Driver[];
}

const EMPTY: Omit<ForecastResult, "day" | "status" | "missingDays"> = {
  model: null, kg: null, kgRounded: null, maeKg: null, p80Kg: null, lowKg: null, highKg: null,
  backtestDays: 0, naiveMaeKg: null, gainPct: null, biasKg: null, drivers: [],
};

export function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))];
}

/**
 * Prévoit les invendus du jour `target.day`.
 * `obs` : jours passés (kg d'invendus réellement constatés, 0 si « rien à déclarer »), triés par date.
 */
export function forecast(obs: Obs[], target: DayContext): ForecastResult {
  const history = obs.filter((o) => o.day < target.day);
  if (history.length < MIN_DAYS) {
    return { ...EMPTY, status: "insuffisant", missingDays: MIN_DAYS - history.length, day: target.day };
  }
  const bt = backtest(history);
  const candidates = SIMPLEST_FIRST.filter((m) => bt.mae[m] !== null);
  const best = Math.min(...candidates.map((m) => bt.mae[m] as number));
  // À précision quasi égale, on garde le modèle le plus simple (moins de risque de sur-apprentissage)
  const model = candidates.find((m) => (bt.mae[m] as number) <= best + 0.02) ?? "semaine";
  const pred = predictWith(model, history, target) ?? predictWith("semaine", history, target);
  if (!pred) return { ...EMPTY, status: "insuffisant", missingDays: 0, day: target.day };

  const mae = bt.mae[model] as number;
  const p80 = bt.errors[model].length ? quantile(bt.errors[model], 0.8) : mae;
  const kgRounded = roundHalf(pred.kg);
  const naive = bt.naiveMae;
  return {
    status: mae <= TARGET_MAE_KG && bt.days >= MIN_BACKTEST_DAYS ? "cible_atteinte" : "en_progression",
    missingDays: 0,
    day: target.day,
    model,
    kg: pred.kg,
    kgRounded,
    maeKg: mae,
    p80Kg: p80,
    lowKg: Math.max(0, Math.floor((pred.kg - p80) * 2) / 2),
    highKg: Math.ceil((pred.kg + p80) * 2) / 2,
    backtestDays: bt.days,
    naiveMaeKg: naive,
    gainPct: naive && naive > 0 ? Math.round(((naive - mae) / naive) * 100) : null,
    biasKg: bt.bias[model],
    drivers: pred.drivers,
  };
}

// ---------- Aides à la décision ----------

/**
 * Répartit un total (arrondi au demi-kilo) entre catégories selon leurs parts récentes,
 * en gardant exactement le total (méthode du plus fort reste, par pas de 0,5 kg).
 */
export function allocateHalfKg<K extends string>(totalKg: number, weights: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const keys = (Object.keys(weights) as K[]).filter((k) => (weights[k] ?? 0) > 0);
  const out: Partial<Record<K, number>> = {};
  if (!keys.length || totalKg <= 0) return out;
  const sum = keys.reduce((s, k) => s + (weights[k] as number), 0);
  const units = Math.round(totalKg * 2); // demi-kilos à répartir
  const raw = keys.map((k) => ({ k, v: ((weights[k] as number) / sum) * units }));
  const floors = raw.map((r) => ({ ...r, n: Math.floor(r.v), rest: r.v - Math.floor(r.v) }));
  let left = units - floors.reduce((s, r) => s + r.n, 0);
  for (const r of [...floors].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    r.n += 1;
    left -= 1;
  }
  for (const r of floors) if (r.n > 0) out[r.k] = r.n / 2;
  return out;
}

/** Réduction de production prudente : 80 % de l'excédent d'invendus au-delà d'une réserve de 0,5 kg, par pas de 0,5 kg */
export function suggestCut(predictedKg: number, bufferKg = 0.5, prudence = 0.8): number {
  return Math.floor((Math.max(0, predictedKg - bufferKg) * prudence) / 0.5) * 0.5;
}
