import { AppShell } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { ActionForm } from "@/components/admin/action-form";
import { Plate } from "@/components/brand/category-hero";
import { PlateCarousel } from "@/components/brand/plate-carousel";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/db";
import { requirePicker } from "@/lib/session";
import { basketCategory, basketStatus } from "@/lib/domain/baskets";
import { formatDateTime, formatDayLong, parisDay } from "@/lib/domain/time";
import { BASKET_CASH_NOTICE, formatEuros } from "@/lib/domain/pricing";
import { PRODUCT_VISUALS } from "@/lib/products";
import { cancelBasketAction, reserveBasketAction } from "./actions";
import { RefreshBaskets } from "./refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paniers à récupérer" };

const SLIDES = [
  { image: PRODUCT_VISUALS.PAIN.image, bold: "Pain", light: "à réserver" },
  { image: PRODUCT_VISUALS.VIENNOISERIE.image, bold: "Croissants", light: "à réserver" },
  { image: PRODUCT_VISUALS.PATISSERIE.image, bold: "Tartes", light: "à réserver" },
  { image: PRODUCT_VISUALS.AUTRE.image, bold: "Quiches", light: "à réserver" },
];
const statusVariant = { DISPONIBLE: "success", RESERVE: "warning", RECUPERE: "info", RETIRE: "default" } as const;

export default async function BasketsPage({ searchParams }: { searchParams: Promise<{ reservation?: string }> }) {
  const user = await requirePicker();
  const unavailable = (await searchParams).reservation === "indisponible";
  const now = new Date();
  const detail = {
    id: true, title: true, contents: true, quantity: true, priceCents: true, pickupStart: true, pickupEnd: true,
    bakery: { select: { name: true, address: true, postalCode: true, city: true } },
  } as const;
  const [available, mine] = await Promise.all([
    prisma.basket.findMany({
      where: { status: "DISPONIBLE", deletedAt: null, pickupEnd: { gt: now }, bakery: { active: true, pendingApproval: false } },
      orderBy: { pickupEnd: "asc" }, select: detail,
    }),
    prisma.basket.findMany({
      where: { pickerId: user.id }, orderBy: { pickupStart: "desc" },
      select: { ...detail, status: true, pickupCode: true },
    }),
  ]);
  const hasActive = mine.some((b) => b.status === "RESERVE" && b.pickupEnd > now);
  const AVAIL = (
        <section aria-labelledby="disponibles">
          <h2 id="disponibles" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Paniers disponibles</h2>
          {available.length === 0 && <p className="mt-4 text-sm text-soft">Aucun panier disponible pour le moment.</p>}
          <ul className="mt-2 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-16 lg:divide-y-0">
            {available.map((basket) => (
              <li key={basket.id} className="py-6 lg:border-b lg:border-line">
                <BasketDetails basket={basket} />
                <ActionForm action={reserveBasketAction.bind(null, basket.id)} submitLabel="Réserver ce panier" size="xl" buttonClassName="w-full" className="mt-4" />
              </li>
            ))}
          </ul>
        </section>
  );
  const MINE = (
        <section aria-labelledby="mes-retraits">
          <h2 id="mes-retraits" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Mes retraits</h2>
          {mine.length === 0 && <p className="mt-4 text-sm text-soft">Vous n’avez pas encore réservé de panier.</p>}
          <ul className="mt-2 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-16 lg:divide-y-0">
            {mine.map((basket) => {
              const code = basket.status === "RESERVE" && basket.pickupEnd > now ? basket.pickupCode : null;
              return (
                <li key={basket.id} className="py-6 lg:border-b lg:border-line">
                  <BasketDetails basket={basket} badge={<Badge variant={statusVariant[basket.status]}>{basketStatus(basket.status, basket.pickupEnd, now)}</Badge>} />
                  {code && (
                    <>
                      <p className="mt-4 rounded-2xl bg-chip px-4 py-3 text-sm text-chip-ink">
                        Code à montrer à la boulangerie
                        <strong className="mt-1 block font-mono text-2xl tracking-[0.25em]">{code}</strong>
                      </p>
                      <ActionForm action={cancelBasketAction.bind(null, basket.id, code)} submitLabel="Annuler ma réservation" variant="outline" size="lg" buttonClassName="w-full" className="mt-1" />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
  );
  return (
    <AppShell title="Retrait des invendus" nav={[{ href: "/paniers", label: "Paniers" }]}>
      <RefreshBaskets />
      <div className="space-y-12 lg:space-y-16">
        {unavailable && <Alert variant="info">Ce panier a déjà été réservé ou n’est plus disponible.</Alert>}

        {/* Héros d'origine (assiettes animées de l'écran de connexion) */}
        <header className="lg:grid lg:grid-cols-2 lg:items-center lg:gap-x-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute first-letter:uppercase">{formatDayLong(parisDay(now))}</p>
            <h1 className="mt-3 text-[28px] font-light leading-[1.15] text-ink lg:text-5xl">
              Les invendus
              <br />
              <span className="font-extrabold">de votre quartier.</span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-soft">
              Réservez un panier, puis récupérez-le directement en boutique pendant le créneau indiqué, avec votre code. {available.length > 0 ? `${available.length} panier${available.length > 1 ? "s" : ""} disponible${available.length > 1 ? "s" : ""} en ce moment.` : ""}
            </p>
          </div>
          <PlateCarousel slides={SLIDES} className="mt-4 h-[240px] lg:mt-0 lg:h-[340px]" />
        </header>

        {hasActive ? <>{MINE}{AVAIL}</> : <>{AVAIL}{MINE}</>}
      </div>
    </AppShell>
  );
}

function BasketDetails({ basket, badge }: { basket: {
  title: string; contents: string; quantity: string; priceCents: number; pickupStart: Date; pickupEnd: Date;
  bakery: { name: string; address: string; postalCode: string; city: string };
}; badge?: React.ReactNode }) {
  const plate = PRODUCT_VISUALS[basketCategory(`${basket.title} ${basket.contents} ${basket.quantity}`)].image;
  return (
    <div className="flex gap-4">
      <Plate src={plate} className="h-20 w-20 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold leading-snug">{basket.title}</h3>
          {badge}
        </div>
        <p className="whitespace-pre-line break-words text-sm text-soft">{basket.contents}</p>
        <p className="text-sm text-soft">{basket.quantity} · <b className="font-semibold text-ink">{basket.priceCents ? formatEuros(basket.priceCents) : "Gratuit"}</b></p>
        {basket.priceCents > 0 && <p className="text-[11px] text-mute">{BASKET_CASH_NOTICE}</p>}
        <p className="text-sm"><b className="font-semibold">{basket.bakery.name}</b><br /><span className="text-soft">{basket.bakery.address}, {basket.bakery.postalCode} {basket.bakery.city}</span></p>
        <p className="text-xs text-mute">Retrait du {formatDateTime(basket.pickupStart)} au {formatDateTime(basket.pickupEnd)}</p>
      </div>
    </div>
  );
}
