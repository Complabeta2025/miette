import "server-only";

/** Géocodage via le service public Géoplateforme (IGN), sans clé ni traçage */
export async function geocode(q: string): Promise<{ lat: number; lng: number; label: string } | null> {
  if (q.trim().length < 5) return null;
  try {
    const res = await fetch(`https://data.geopf.fr/geocodage/search?limit=1&q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: { label: string } }[] };
    const f = json.features?.[0];
    return f ? { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.label } : null;
  } catch {
    return null;
  }
}
