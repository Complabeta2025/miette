import { redirect } from "next/navigation";
import { basketsEnabled } from "@/lib/features";
import { prisma } from "@/lib/db";
import { requireBakery } from "@/lib/session";
import { declarationLock, todayDeclarations, usualQuantities } from "@/lib/services/declarations";
import { dayToDate, formatDayLong, parisDay, parisWeekday } from "@/lib/domain/time";
import { STOP_STATUS_LABELS, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { formatKg } from "@/lib/domain/conversion";
import { DeclarationForm } from "./declaration-form";
import { Alert } from "@/components/ui/alert";
import { STOP_REASONS } from "@/lib/domain/types";
import { formatEuros } from "@/lib/domain/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ce soir" };

export default async function BakeryTonight() {
  const user = await requireBakery();
  if (basketsEnabled()) redirect("/boulangerie/paniers");
  const day = parisDay();
  const [bakery, decls, usual, locked, stop, closure] = await Promise.all([
    prisma.bakery.findUniqueOrThrow({ where: { id: user.bakeryId } }),
    todayDeclarations(user.bakeryId, day),
    usualQuantities(user.bakeryId, day),
    declarationLock(user.bakeryId),
    prisma.pickupStop.findFirst({
      where: { bakeryId: user.bakeryId, route: { date: dayToDate(day) } },
      include: { collections: true },
    }),
    prisma.bakeryClosure.findUnique({ where: { bakeryId_date: { bakeryId: user.bakeryId, date: dayToDate(day) } } }),
  ]);

  const current =
    decls.length === 0
      ? null
      : {
          nothing: decls.some((d) => d.nothingToDeclare),
          items: Object.fromEntries(
            decls.filter((d) => d.category).map((d) => [d.category, { qty: d.estimatedQty, unit: d.unit, mode: d.mode, unitPriceCents: d.unitPriceCents }]),
          ) as Partial<Record<CategoryCode, { qty: number; unit: UnitCode; mode: "DON" | "VENTE"; unitPriceCents: number | null }>>,
        };
  const closedToday = bakery.closedDays.includes(parisWeekday());

  return (
    <div className="space-y-6">
      {closure && (
        <Alert variant="info">
          Fermeture exceptionnelle indiquée aujourd&apos;hui{closure.reason ? ` (${closure.reason})` : ""} : pas de passage du collecteur.{" "}
          <a className="underline" href="/boulangerie/fermetures">Modifier</a>
        </Alert>
      )}
      {locked && !closure && (
        <p className="text-sm text-soft">
          Une erreur dans votre déclaration ? <a className="font-semibold text-ink underline" href="/boulangerie/signaler?type=correction">Demander une correction</a> : l&apos;administration la valide selon l&apos;avancement de la tournée.
        </p>
      )}
      {closedToday && !current && !closure && (
        <Alert variant="info">Votre boutique est indiquée fermée aujourd&apos;hui. Vous pouvez quand même déclarer si besoin.</Alert>
      )}
      <DeclarationForm
        weekdayLabel={formatDayLong(day)}
        cutoff={bakery.declarationCutoff}
        locked={locked}
        usual={usual}
        current={current}
      />
      <p className="text-center text-xs text-mute">
        Passage du collecteur entre {bakery.pickupWindowStart.replace(":", "\u00a0h\u00a0")} et {bakery.pickupWindowEnd.replace(":", "\u00a0h\u00a0")}
      </p>
      {stop && (
        <Alert variant={stop.status === "COLLECTE" ? "success" : "info"}>
          Collecte du jour : <strong>{STOP_STATUS_LABELS[stop.status]}</strong>
          {(stop.status === "COLLECTE" || stop.status === "PARTIEL") &&
            ` — ${formatKg(Math.round(stop.collections.reduce((s, c) => s + c.actualWeightKg, 0) * 10) / 10)} pesés (poids réel).`}
          {stop.reason && ` Motif : ${STOP_REASONS[stop.reason] ?? stop.reason}.`}
          {stop.cashReceivedCents !== null && ` Espèces remises : ${formatEuros(stop.cashReceivedCents)}.`}
          {stop.status === "A_FAIRE" && ` — vous êtes l'arrêt n° ${stop.order} de la tournée.`}
        </Alert>
      )}
    </div>
  );
}
