import { prisma } from "@/lib/db";
import { declarationStatus } from "@/lib/services/admin-stats";
import { getSettings } from "@/lib/services/settings";
import { dayToDate, formatDateTime, formatDayLong, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { ROUTE_STATUS_LABELS, STOP_REASONS, STOP_STATUS_LABELS, TRANSPORT_LABELS } from "@/lib/domain/types";
import { formatEuros } from "@/lib/domain/pricing";
import { PageTitle } from "@/components/admin/page-title";
import { DayPicker } from "@/components/admin/day-picker";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { CapacityBar } from "@/components/collector/capacity-bar";
import { RouteMapLazy } from "@/components/collector/route-map-lazy";
import { cancelStopAction, generateRoutesAction, moveStopAction, reassignRoute, validateRouteAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tournées" };

export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const sp = await searchParams;
  const day = sp.jour && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : parisDay();
  const [routes, decl, collectors, settings] = await Promise.all([
    prisma.route.findMany({
      where: { date: dayToDate(day) },
      include: { collector: { include: { user: true } }, stops: { orderBy: { order: "asc" }, include: { bakery: true, collections: true } } },
    }),
    declarationStatus(day),
    prisma.collector.findMany({ where: { active: true }, include: { user: true } }),
    getSettings(),
  ]);
  const locked = routes.some((r) => r.status !== "PLANIFIEE");
  const totalDeclared = decl.reduce((s, d) => s + d.kg, 0);
  const totalCapacity = collectors.reduce((s, c) => s + c.capacityKg, 0);

  return (
    <div className="space-y-6">
      <PageTitle title={`Tournées — ${formatDayLong(day)}`}>
        <DayPicker day={day} action="/admin/tournees" />
      </PageTitle>

      <Card>
        <CardHeader><CardTitle>Déclarations du jour</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <ul className="flex flex-wrap gap-2 text-sm">
            {decl.map((d) => (
              <li key={d.id} className="rounded-lg border border-stone-200 px-2 py-1">
                {d.name} :{" "}
                <strong>{d.status === "DECLAREE" ? formatKg(d.kg) : d.status === "RIEN" ? "rien" : d.closed ? "fermée" : "en attente"}</strong>
              </li>
            ))}
          </ul>
          <CapacityBar kg={Math.round(totalDeclared * 10) / 10} capacity={totalCapacity} label="Total déclaré / capacité des collecteurs" />
          {!locked && (
            <ActionForm action={generateRoutesAction} submitLabel={routes.length ? "Recalculer la tournée" : "Générer la tournée"}>
              <input type="hidden" name="day" value={day} />
            </ActionForm>
          )}
          {locked && <p className="text-sm text-stone-700">Tournée démarrée : elle ne peut plus être recalculée.</p>}
        </CardContent>
      </Card>

      {routes.length === 0 && <p>Aucune tournée pour ce jour.</p>}
      {routes.map((r) => (
        <Card key={r.id}>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>
              {r.collector.user.name} · {TRANSPORT_LABELS[r.collector.transportMode]} · {r.distanceKm.toLocaleString("fr-FR")} km
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant={r.status === "TERMINEE" ? "success" : r.status === "EN_COURS" ? "info" : "default"}>{ROUTE_STATUS_LABELS[r.status]}</Badge>
              {r.status === "PLANIFIEE" && collectors.length > 1 && (
                <ActionForm action={reassignRoute} submitLabel="Réaffecter" size="sm" variant="outline" className="flex items-center gap-2 [&>button]:mt-0">
                  <input type="hidden" name="id" value={r.id} />
                  <Select name="collectorId" defaultValue={r.collectorId} aria-label="Collecteur" className="h-9 text-sm">
                    {collectors.map((c) => <option key={c.id} value={c.id}>{c.user.name}</option>)}
                  </Select>
                </ActionForm>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {[...new Set(r.stops.filter((s) => s.trip > 0).map((s) => s.trip))].map((t) => (
              <CapacityBar
                key={t}
                kg={Math.round(r.stops.filter((s) => s.trip === t && s.status !== "ANNULE").reduce((a, s) => a + s.estimatedKg, 0) * 10) / 10}
                capacity={r.collector.capacityKg}
                label={`Rotation ${t} · charge estimée`}
              />
            ))}
            <p className="text-xs text-stone-600">Distance totale estimée ({r.distanceKm.toLocaleString("fr-FR")} km) : ce n’est pas un itinéraire routier confirmé.</p>
            {r.status === "PLANIFIEE" && (
              r.validatedAt ? (
                <p className="text-sm font-semibold text-ok">Plan validé le {formatDateTime(r.validatedAt)}</p>
              ) : (
                <ActionForm action={validateRouteAction} submitLabel="Valider le plan" size="sm">
                  <input type="hidden" name="id" value={r.id} />
                </ActionForm>
              )
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              <ol className="space-y-2 text-sm">
                {r.stops.map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-2 rounded-lg border border-stone-200 p-2">
                    <span>
                      <strong>{s.order}. {s.bakery.name}</strong>
                      <br />
                      estimé {formatKg(s.estimatedKg)}
                      {(s.status === "COLLECTE" || s.status === "PARTIEL") && ` · pesé ${formatKg(Math.round(s.collections.reduce((a, c) => a + c.actualWeightKg, 0) * 10) / 10)}`}
                      {s.collectedAt && ` · ${formatDateTime(s.collectedAt)}`}
                      {s.temperatureC !== null && ` · ${s.temperatureC} °C`}
                      {s.visualCheckOk === false && " · ⚠ non conforme"}
                      {s.reason && ` · motif : ${STOP_REASONS[s.reason] ?? s.reason}`}
                      {s.cashDueCents !== null && ` · espèces dues ${formatEuros(s.cashDueCents)}, remises ${s.cashReceivedCents !== null ? formatEuros(s.cashReceivedCents) : "—"}`}
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <Badge>{STOP_STATUS_LABELS[s.status]}</Badge>
                      {s.trip > 0 && <span className="text-xs text-stone-600">rotation {s.trip}</span>}
                      {r.status === "PLANIFIEE" && s.status === "A_FAIRE" && (
                        <span className="flex gap-1">
                          <ActionForm action={moveStopAction} submitLabel="↑" size="sm" variant="outline" className="[&>button]:mt-0">
                            <input type="hidden" name="stopId" value={s.id} /><input type="hidden" name="direction" value="up" />
                          </ActionForm>
                          <ActionForm action={moveStopAction} submitLabel="↓" size="sm" variant="outline" className="[&>button]:mt-0">
                            <input type="hidden" name="stopId" value={s.id} /><input type="hidden" name="direction" value="down" />
                          </ActionForm>
                        </span>
                      )}
                      {s.status === "REPORTE" && (
                        <ActionForm action={cancelStopAction} submitLabel="Annuler cet arrêt" size="sm" variant="outline" className="[&>button]:mt-0">
                          <input type="hidden" name="stopId" value={s.id} />
                        </ActionForm>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
              <RouteMapLazy
                height="360px"
                depot={{ lat: settings.depotLat, lng: settings.depotLng, name: settings.depotName }}
                stops={r.stops.map((s) => ({ id: s.id, order: s.order, name: s.bakery.name, address: s.bakery.address, lat: s.bakery.lat, lng: s.bakery.lng, done: s.status !== "A_FAIRE" }))}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
