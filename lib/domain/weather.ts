/** Clé de lieu arrondie à ~1 km : seule cette position approximative est envoyée au service météo */
export function placeKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

export function parsePlaceKey(key: string): { lat: number; lng: number } {
  const [lat, lng] = key.split(",").map(Number);
  return { lat, lng };
}

export interface DailyWeather {
  day: string;
  tempMaxC: number;
  tempMinC: number;
  precipMm: number;
}

/** Lit la réponse « daily » d'Open-Meteo ; ignore les jours incomplets */
export function parseOpenMeteo(json: unknown): DailyWeather[] {
  const d = (json as { daily?: { time?: string[]; temperature_2m_max?: (number | null)[]; temperature_2m_min?: (number | null)[]; precipitation_sum?: (number | null)[] } })?.daily;
  if (!d?.time || !d.temperature_2m_max || !d.temperature_2m_min || !d.precipitation_sum) return [];
  const out: DailyWeather[] = [];
  d.time.forEach((day, i) => {
    const tmax = d.temperature_2m_max![i];
    const tmin = d.temperature_2m_min![i];
    const rain = d.precipitation_sum![i];
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof tmax === "number" && typeof tmin === "number" && typeof rain === "number") {
      out.push({ day, tempMaxC: tmax, tempMinC: tmin, precipMm: rain });
    }
  });
  return out;
}
