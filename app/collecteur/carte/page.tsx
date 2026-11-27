import { requireCollector } from "@/lib/session";
import { collectorTodayRoute } from "@/lib/services/collector";
import { getSettings } from "@/lib/services/settings";
import { formatKg } from "@/lib/domain/conversion";
import { RouteMapLazy } from "@/components/collector/route-map-lazy";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carte de la tournée" };

export default async function MapPage() {
  const user = await requireCollector();
  const [route, settings] = await Promise.all([collectorTodayRoute(user.collectorId), getSettings()]);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Carte de la tournée</h1>
      <RouteMapLazy
        depot={{ lat: settings.depotLat, lng: settings.depotLng, name: settings.depotName }}
        mode={route?.collector.transportMode === "UTILITAIRE_ELEC" ? "driving" : "bicycling"}
        stops={(route?.stops ?? []).map((s) => ({
          id: s.id,
          order: s.order,
          name: s.bakery.name,
          address: `${s.bakery.address}, ${s.bakery.postalCode}`,
          lat: s.bakery.lat,
          lng: s.bakery.lng,
          done: s.status !== "A_FAIRE",
          href: `/collecteur/arret/${s.id}`,
          label: `Estimé ${formatKg(s.estimatedKg)}`,
        }))}
      />
      <p className="text-sm text-stone-700">Tracé indicatif à vol d&apos;oiseau. Utilisez Google Maps ou Waze pour le guidage.</p>
    </div>
  );
}
