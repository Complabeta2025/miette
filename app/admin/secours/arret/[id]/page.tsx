import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { stopDetail } from "@/lib/services/collector";
import { CATEGORY_LABELS, UNIT_LABELS, type CategoryCode } from "@/lib/domain/types";
import { formatEuros } from "@/lib/domain/pricing";
import { StopForm } from "@/app/collecteur/arret/[id]/stop-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saisie de secours" };

/** Ressaisie d'un arrêt par l'administration (pesées et espèces notées sur papier) ; l'audit indique l'administrateur */
export default async function BackupStopPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("ADMIN");
  const { id } = await params;
  const raw = await prisma.pickupStop.findUnique({ where: { id }, select: { route: { select: { collectorId: true } } } });
  if (!raw) notFound();
  const data = await stopDetail(id, raw.route.collectorId);
  if (!data) notFound();
  const { stop, declarations, capacityLeft } = data;
  const estimates: Partial<Record<CategoryCode, number>> = {};
  for (const d of declarations) if (d.category) estimates[d.category] = d.estimatedKg;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <a href="/admin/secours" className="text-sm font-semibold underline">← Plan de secours</a>
      <h1 className="text-2xl font-extrabold">{stop.bakery.name}</h1>
      <p className="text-sm text-stone-700">Saisie de secours au nom de l’administration (visible dans le journal).</p>
      <ul className="text-sm">
        {declarations.map((d) => (
          <li key={d.id}>
            {CATEGORY_LABELS[d.category!]} : {d.estimatedQty.toLocaleString("fr-FR")} {UNIT_LABELS[d.unit]}
            {d.mode === "VENTE" && d.totalPriceCents ? ` · vente ${formatEuros(d.totalPriceCents)}` : " · don"}
          </li>
        ))}
      </ul>
      <StopForm
        stopId={stop.id}
        endpoint={`/api/admin/arrets/${stop.id}`}
        nextHref="/admin/secours"
        estimates={estimates}
        capacityLeftKg={capacityLeft}
        deferred={stop.status === "REPORTE"}
        saleLines={declarations.filter((d) => d.mode === "VENTE" && d.category && d.unitPriceCents).map((d) => ({ category: d.category!, unit: d.unit, unitPriceCents: d.unitPriceCents!, declaredQty: d.estimatedQty }))}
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
