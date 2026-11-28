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
            decls.filter((d) => d.category).map((d) => [d.category, { qty: d.estimatedQty, unit: d.unit, mode: d.mode, unitPriceCents: d.unitPriceCents }]),
          ) as Partial<Record<CategoryCode, { qty: number; unit: UnitCode; mode: "DON" | "VENTE"; unitPriceCents: number | null }>>,
        };
  const closedToday = bakery.closedDays.includes(parisWeekday());

  return (
    <div className="space-y-6">
      {closedToday && !current && (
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
          {stop.status === "COLLECTE" &&
            ` — ${formatKg(stop.collections.reduce((s, c) => s + c.actualWeightKg, 0))} pesés. Merci !`}
          {stop.status === "A_FAIRE" && ` — vous êtes l'arrêt n° ${stop.order} de la tournée.`}
        </Alert>
      )}
    </div>
  );
}
