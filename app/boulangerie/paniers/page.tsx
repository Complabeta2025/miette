import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/action-form";
import { Plate } from "@/components/brand/category-hero";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/input";
import { basketsEnabled } from "@/lib/features";
import { requireBakery } from "@/lib/session";
import { prisma } from "@/lib/db";
import { basketCategory, basketStatus } from "@/lib/domain/baskets";
import { addDays, formatDateTime, formatDayLong, parisDay, parisTime } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";
import { PRODUCT_VISUALS } from "@/lib/products";
import { handOverBasketAction, withdrawBasketAction } from "@/app/paniers/actions";
import { RefreshBaskets } from "@/app/paniers/refresh";
import { PublishBasketForm } from "./publish-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes paniers" };

const statusVariant = { DISPONIBLE: "success", RESERVE: "warning", RECUPERE: "info", RETIRE: "default" } as const;

export default async function BakeryBasketsPage() {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const now = new Date();
  const bakery = await prisma.bakery.findUniqueOrThrow({
    where: { id: user.bakeryId },
    select: {
      pickupWindowStart: true, pickupWindowEnd: true,
      baskets: { orderBy: { createdAt: "desc" }, select: {
        id: true, title: true, contents: true, quantity: true, status: true, priceCents: true, pickupStart: true, pickupEnd: true,
        picker: { select: { name: true } },
      } },
    },
  });
  const today = parisDay(now);
  const tomorrow = addDays(today, 1);
  return (
    <div className="space-y-12 lg:space-y-16">
      <RefreshBaskets />
      <PublishBasketForm
        weekdayLabel={formatDayLong(today)}
        windowStart={bakery.pickupWindowStart}
        windowEnd={bakery.pickupWindowEnd}
        days={[{ value: today, label: "Aujourd’hui" }, { value: tomorrow, label: "Demain" }]}
        defaultDay={parisTime(now) < bakery.pickupWindowEnd ? today : tomorrow}
      />
      <section aria-labelledby="mes-paniers">
        <h2 id="mes-paniers" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Mes paniers</h2>
        {bakery.baskets.length === 0 && <p className="mt-4 text-sm text-soft">Aucun panier publié.</p>}
        <ul className="mt-2 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-16 lg:divide-y-0">
          {bakery.baskets.map((basket) => {
            const plate = PRODUCT_VISUALS[basketCategory(`${basket.title} ${basket.contents} ${basket.quantity}`)].image;
            const open = basket.pickupEnd > now;
            return (
              <li key={basket.id} className="flex gap-4 py-5 lg:border-b lg:border-line">
                <Plate src={plate} className="h-16 w-16 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-bold leading-snug">{basket.title}</h3>
                    <Badge variant={statusVariant[basket.status]}>{basketStatus(basket.status, basket.pickupEnd, now)}</Badge>
                  </div>
                  <p className="text-sm text-soft">{basket.quantity} · <b className="font-semibold text-ink">{basket.priceCents ? formatEuros(basket.priceCents) : "Don gratuit"}</b></p>
                  <p className="text-xs text-mute">Retrait du {formatDateTime(basket.pickupStart)} au {formatDateTime(basket.pickupEnd)}</p>
                  {basket.picker && <p className="text-sm text-soft">Personne chargée du retrait · <b className="font-semibold text-ink">{basket.picker.name}</b></p>}
                  {basket.status === "RESERVE" && basket.pickupStart <= now && open && (
                    <ActionForm action={handOverBasketAction.bind(null, basket.id)} submitLabel="Confirmer la remise" className="pt-2" size="lg">
                      <Label htmlFor={`code-${basket.id}`}>Code de retrait présenté en boutique</Label>
                      <input id={`code-${basket.id}`} name="code" maxLength={16} required autoComplete="off" className="h-12 w-full rounded-full border border-stone-300 bg-white px-5 font-mono text-lg uppercase tracking-widest text-ink focus:border-ink focus:outline-none focus-visible:outline-none" />
                    </ActionForm>
                  )}
                  {open && (basket.status === "DISPONIBLE" || basket.status === "RESERVE") && (
                    <ActionForm action={withdrawBasketAction.bind(null, basket.id)} submitLabel="Retirer le panier" variant="outline" size="sm" />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
