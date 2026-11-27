import { prisma } from "@/lib/db";
import { requireBakery } from "@/lib/session";
import { declarationLock, todayDeclarations, usualQuantities } from "@/lib/services/declarations";
import { dayToDate, formatDayLong, parisDay, parisWeekday } from "@/lib/domain/time";
import { STOP_STATUS_LABELS, type CategoryCode, type UnitCode } from "@/lib/domain/types";
import { formatKg } from "@/lib/domain/conversion";
import { DeclarationForm } from "./declaration-form";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ce soir" };

export default async function BakeryTonight() {
  const user = await requireBakery();
  const day = parisDay();
  const [bakery, decls, usual, locked, stop] = await Promise.all([
    prisma.bakery.findUniqueOrThrow({ where: { id: user.bakeryId } }),
    todayDeclarations(user.bakeryId, day),
    usualQuantities(user.bakeryId, day),
    declarationLock(user.bakeryId),
    prisma.pickupStop.findFirst({
      where: { bakeryId: user.bakeryId, route: { date: dayToDate(day) } },
      include: { collections: true },
    }),
  ]);

  const current =
    decls.length === 0
      ? null
      : {
          nothing: decls.some((d) => d.nothingToDeclare),
          items: Object.fromEntries(
            decls.filter((d) => d.category).map((d) => [d.category, { qty: d.estimatedQty, unit: d.unit }]),
          ) as Partial<Record<CategoryCode, { qty: number; unit: UnitCode }>>,
        };
  const closedToday = bakery.closedDays.includes(parisWeekday());

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold first-letter:uppercase text-stone-700">{formatDayLong(day)}</p>
      {closedToday && !current && (
        <Alert variant="info">Votre boutique est indiquée fermée aujourd&apos;hui. Vous pouvez quand même déclarer si besoin.</Alert>
      )}
      <DeclarationForm cutoff={bakery.declarationCutoff} locked={locked} usual={usual} current={current} />
      <p className="text-center text-sm text-stone-700">
        Passage prévu entre {bakery.pickupWindowStart} et {bakery.pickupWindowEnd}
      </p>
      {stop && (
        <Alert variant={stop.status === "COLLECTE" ? "success" : "info"}>
          Collecte du jour : <strong>{STOP_STATUS_LABELS[stop.status]}</strong>
          {stop.status === "COLLECTE" &&
            ` — ${formatKg(stop.collections.reduce((s, c) => s + c.actualWeightKg, 0))} pesés. Merci !`}
          {stop.status === "A_FAIRE" && ` — vous êtes l'arrêt n° ${stop.order} de la tournée.`}
        </Alert>
      )}
    </div>
  );
}
