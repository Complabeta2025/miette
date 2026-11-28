import { requireCollector } from "@/lib/session";
import { collectorTodayRoute } from "@/lib/services/collector";
import { ensureTodayRoutes } from "@/lib/services/routes";
import { formatDayLong, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { ROUTE_STATUS_LABELS, STOP_STATUS_LABELS, TRANSPORT_LABELS } from "@/lib/domain/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CapacityBar } from "@/components/collector/capacity-bar";
import { NavLinks } from "@/components/collector/nav-links";
import { buttonVariants } from "@/components/ui/button";
import { OfflinePrefetch } from "@/components/collector/offline-prefetch";
import { PendingBadge } from "@/components/collector/pending-badge";
import { DesktopMap } from "@/components/collector/desktop-map";
import { getSettings } from "@/lib/services/settings";
import { prisma } from "@/lib/db";
import { dayToDate } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tournée du jour" };

const statusVariant = { A_FAIRE: "default", COLLECTE: "success", PARTIEL: "warning", REFUSE: "danger", ABSENT: "warning", ANNULE: "default", REPORTE: "danger" } as const;

export default async function CollectorHome() {
  const user = await requireCollector();
  await ensureTodayRoutes();
  const day = parisDay();
  const [route, settings] = await Promise.all([collectorTodayRoute(user.collectorId, day), getSettings()]);

  if (!route) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-semibold first-letter:uppercase text-stone-700">{formatDayLong(day)}</p>
        <Card>
          <CardContent className="pt-4">
            <p className="text-lg font-bold">Pas encore de tournée aujourd&apos;hui</p>
            <p className="text-stone-700">La tournée est créée automatiquement après l&apos;heure limite de déclaration, ou par l&apos;admin.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const served = route.stops.filter((s) => s.status !== "REPORTE");
  const deferred = route.stops.filter((s) => s.status === "REPORTE");
  const done = served.filter((s) => s.status !== "A_FAIRE").length;
  // Espèces prévisionnelles à remettre, par boulangerie (ventes déclarées)
  const sales = await prisma.pickupDeclaration.groupBy({
    by: ["bakeryId"],
    where: { date: dayToDate(day), mode: "VENTE", bakeryId: { in: route.stops.map((x) => x.bakeryId) } },
    _sum: { totalPriceCents: true },
  });
  const saleOf = new Map(sales.map((x) => [x.bakeryId, x._sum.totalPriceCents ?? 0]));
  const totalSale = served.filter((x) => x.status === "A_FAIRE").reduce((t, x) => t + (saleOf.get(x.bakeryId) ?? 0), 0);
  const collectedKg = route.stops.flatMap((s) => s.collections).reduce((a, c) => a + c.actualWeightKg, 0);
  const mode = route.collector.transportMode === "VELO_CARGO" ? "bicycling" : "driving";
  const next = route.stops.find((s) => s.status === "A_FAIRE");
  const tripKg = (t: number) => route.stops.filter((x) => x.trip === t).reduce((a, x) => a + x.estimatedKg, 0);
  const tripCount = Math.max(1, ...route.stops.map((x) => x.trip));
  const currentTrip = next?.trip ?? 1;
  const carried = route.stops.filter((x) => x.trip === currentTrip && (x.status === "COLLECTE" || x.status === "PARTIEL")).reduce((a, x) => a + x.collections.reduce((b, c) => b + c.actualWeightKg, 0), 0);
  const capacityLeft = Math.round((route.collector.capacityKg - carried) * 10) / 10;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10">
    <div className="space-y-4">
      <OfflinePrefetch urls={["/collecteur/carte", ...route.stops.map((s) => `/collecteur/arret/${s.id}`)]} />
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold first-letter:uppercase text-stone-700">{formatDayLong(day)}</p>
        <Badge variant={route.status === "TERMINEE" ? "success" : route.status === "EN_COURS" ? "info" : "default"}>
          {ROUTE_STATUS_LABELS[route.status]}
        </Badge>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-2xl font-extrabold">{done}/{served.length}</p>
              <p className="text-xs text-stone-700">arrêts faits</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold">{route.distanceKm.toLocaleString("fr-FR")} km</p>
              <p className="text-xs text-stone-700">{TRANSPORT_LABELS[route.collector.transportMode]}</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold">{formatKg(Math.round(collectedKg * 10) / 10)}</p>
              <p className="text-xs text-stone-700">pesés</p>
            </div>
          </div>
          <CapacityBar kg={Math.round(tripKg(currentTrip) * 10) / 10} capacity={route.collector.capacityKg} label={tripCount > 1 ? `Rotation ${currentTrip}/${tripCount} · charge estimée / capacité` : undefined} />
          <p className="text-sm text-stone-700">
            Place restante dans le véhicule : <strong>{formatKg(capacityLeft)}</strong>
            {totalSale > 0 && <> · Espèces prévues à remettre : <strong>{formatEuros(totalSale)}</strong></>}
          </p>
          {tripCount > 1 && <p className="text-sm text-stone-700">Cette tournée dépasse {formatKg(route.collector.capacityKg)} : retour au dépôt entre deux rotations.</p>}
          <p className="text-xs text-stone-600">Distances estimées : ce n’est pas un itinéraire routier confirmé.</p>
        </CardContent>
      </Card>

      {next && (
        <a href={`/collecteur/arret/${next.id}`} className={buttonVariants({ size: "xl", className: "w-full" })}>
          Arrêt suivant : {next.bakery.name}
        </a>
      )}

      <ol className="space-y-3" aria-label="Arrêts dans l'ordre de la tournée">
        {served.map((s, i) => (
          <li key={s.id}>
            {i > 0 && s.trip !== served[i - 1].trip && (
              <p className="mb-3 rounded-xl bg-chip px-3 py-2 text-sm font-semibold text-chip-ink">↩ Retour au dépôt : déchargez, puis repartez (rotation {s.trip})</p>
            )}
            <Card className={s.status === "A_FAIRE" ? "" : "opacity-80"}>
              <CardContent className="pt-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-lg font-extrabold text-white" aria-hidden>
                    {s.order}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <a href={`/collecteur/arret/${s.id}`} className="text-lg font-bold underline-offset-2 hover:underline">
                        <span className="sr-only">Arrêt {s.order} : </span>
                        {s.bakery.name}
                      </a>
                      <span className="text-right">
                        <Badge variant={statusVariant[s.status]}>{STOP_STATUS_LABELS[s.status]}</Badge>
                        <PendingBadge stopId={s.id} />
                      </span>
                    </div>
                    <p className="text-sm text-stone-700">
                      {s.bakery.address}, {s.bakery.postalCode} · <span className="whitespace-nowrap">{s.bakery.pickupWindowStart}–{s.bakery.pickupWindowEnd}</span>
                    </p>
                    <p className="text-sm font-semibold">
                      Estimé : {formatKg(s.estimatedKg)}
                      {(saleOf.get(s.bakeryId) ?? 0) > 0 && ` · Espèces : ${formatEuros(saleOf.get(s.bakeryId)!)}`}
                      {(s.status === "COLLECTE" || s.status === "PARTIEL") && ` · Pesé : ${formatKg(Math.round(s.collections.reduce((a, c) => a + c.actualWeightKg, 0) * 10) / 10)}`}
                    </p>
                    <NavLinks lat={s.bakery.lat} lng={s.bakery.lng} mode={mode} className="mt-2" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
      {deferred.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <p className="font-bold text-red-800">Arrêts reportés (capacité du véhicule)</p>
            <ul className="mt-1 text-sm">
              {deferred.map((d) => <li key={d.id}>{d.bakery.name} · {formatKg(d.estimatedKg)} : l’administration doit décider (ne pas passer).</li>)}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
    <aside className="sticky top-32 hidden lg:block" aria-label="Carte de la tournée">
      <DesktopMap
        depot={{ lat: settings.depotLat, lng: settings.depotLng, name: settings.depotName }}
        mode={mode}
        stops={served.map((s) => ({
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
    </aside>
    </div>
  );
}
