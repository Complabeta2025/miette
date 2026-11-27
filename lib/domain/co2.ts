import type { TransportModeCode } from "./types";

export interface Co2Settings {
  co2PerKgFood: number;
  co2PerKmVeloCargo: number;
  co2PerKmUtilitaire: number;
}

export function co2PerKm(mode: TransportModeCode, s: Co2Settings): number {
  return mode === "VELO_CARGO" ? s.co2PerKmVeloCargo : s.co2PerKmUtilitaire;
}

/**
 * CO2 évité (kg CO2e) = kg détournés du gaspillage × facteur − émissions du transport.
 * Estimation simple, hypothèses paramétrables dans les réglages.
 */
export function co2Avoided(
  kgCollected: number,
  km: number,
  mode: TransportModeCode,
  s: Co2Settings,
): number {
  const v = kgCollected * s.co2PerKgFood - km * co2PerKm(mode, s);
  return Math.round(v * 10) / 10;
}
