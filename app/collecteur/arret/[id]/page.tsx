import { notFound } from "next/navigation";
import { requireCollector } from "@/lib/session";
import { stopDetail } from "@/lib/services/collector";
import { formatKg } from "@/lib/domain/conversion";
import { CASH_SHORT, formatEuros } from "@/lib/domain/pricing";
import { CATEGORY_LABELS, STOP_STATUS_LABELS, UNIT_LABELS, type CategoryCode } from "@/lib/domain/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavLinks } from "@/components/collector/nav-links";
import { StopForm } from "./stop-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Arrêt" };

export default async function StopPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireCollector();
  const { id } = await params;
  const data = await stopDetail(id, user.collectorId);
  if (!data) notFound();
  const { stop, declarations, capacityLeft } = data;
  const orders = stop.route.stops;
  const idx = orders.findIndex((s) => s.id === stop.id);
  const next = orders[idx + 1];

  const estimates: Partial<Record<CategoryCode, number>> = {};
  for (const d of declarations) if (d.category) estimates[d.category] = d.estimatedKg;

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10 lg:space-y-0">
      <a href="/collecteur" className="text-sm font-semibold text-ink underline underline-offset-4 lg:col-span-2">← Retour à la tournée</a>
      <Card>
        <CardContent className="space-y-2 pt-4">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-2xl font-extrabold">
              <span className="mr-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-lg text-white">{stop.order}</span>
              {stop.bakery.name}
            </h1>
            <Badge>{STOP_STATUS_LABELS[stop.status]}</Badge>
          </div>
          <p className="text-stone-700">
            {stop.bakery.address}, {stop.bakery.postalCode} {stop.bakery.city}
            <br />
            Créneau {stop.bakery.pickupWindowStart}–{stop.bakery.pickupWindowEnd}
            {stop.bakery.contactName && ` · ${stop.bakery.contactName}`}
            {stop.bakery.phone && (
              <>
                {" · "}
                <a className="whitespace-nowrap underline" href={`tel:${stop.bakery.phone.replace(/\s/g, "")}`}>{stop.bakery.phone}</a>
              </>
            )}
          </p>
          <NavLinks lat={stop.bakery.lat} lng={stop.bakery.lng} mode="bicycling" />
          <div className="rounded-xl bg-stone-100 p-3">
            <p className="text-sm font-bold">Déclaré par la boulangerie</p>
            {declarations.length === 0 ? (
              <p className="text-sm">Aucune déclaration.</p>
            ) : (
              <ul className="text-sm">
                {declarations.map((d) => (
                  <li key={d.id}>
                    {CATEGORY_LABELS[d.category!]} : {d.estimatedQty.toLocaleString("fr-FR")} {UNIT_LABELS[d.unit]}
                    {d.unit === "PIECES" && ` (≈ ${formatKg(d.estimatedKg)})`}
                    {d.mode === "VENTE" && d.totalPriceCents ? ` · vente ${formatEuros(d.totalPriceCents)}` : " · don"}
                  </li>
                ))}
              </ul>
            )}
            {declarations.some((d) => d.mode === "VENTE") && (
              <div className="mt-3 rounded-xl bg-chip px-3 py-2 text-chip-ink">
                <p className="text-sm font-semibold">
                  À remettre en espèces à la boulangerie : {formatEuros(declarations.reduce((t, d) => t + (d.mode === "VENTE" ? d.totalPriceCents ?? 0 : 0), 0))}
                </p>
                <p className="text-xs">{CASH_SHORT} : prévoyez la monnaie.</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <StopForm
        stopId={stop.id}
        nextHref={next ? `/collecteur/arret/${next.id}` : "/collecteur"}
        estimates={estimates}
        capacityLeftKg={capacityLeft}
        deferred={stop.status === "REPORTE"}
        saleLines={declarations
          .filter((d) => d.mode === "VENTE" && d.category && d.unitPriceCents)
          .map((d) => ({ category: d.category!, unit: d.unit, unitPriceCents: d.unitPriceCents!, declaredQty: d.estimatedQty }))}
        existing={{
          status: stop.status,
          reason: stop.reason,
          cashReceivedCents: stop.cashReceivedCents,
          pieces: Object.fromEntries(stop.collections.filter((c) => c.piecesTaken !== null).map((c) => [c.category, c.piecesTaken as number])),
          weights: Object.fromEntries(stop.collections.map((c) => [c.category, c.actualWeightKg])),
          temperatureC: stop.temperatureC,
          visualCheckOk: stop.visualCheckOk,
          notes: stop.notes,
        }}
      />
    </div>
  );
}
