import { AppShell } from "@/components/app-shell";
import { Alert } from "@/components/ui/alert";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/db";
import { requirePicker } from "@/lib/session";
import { basketStatus } from "@/lib/domain/baskets";
import { formatDateTime } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";
import { cancelBasketAction, reserveBasketAction } from "./actions";
import { RefreshBaskets } from "./refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paniers à récupérer" };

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
      where: { status: "DISPONIBLE", pickupEnd: { gt: now }, bakery: { active: true, pendingApproval: false } },
      orderBy: { pickupEnd: "asc" }, select: detail,
    }),
    prisma.basket.findMany({
      where: { pickerId: user.id }, orderBy: { pickupStart: "desc" },
      select: { ...detail, status: true, pickupCode: true },
    }),
  ]);
  return (
    <AppShell wide title="Retrait des invendus" nav={[{ href: "/paniers", label: "Paniers" }]}>
      <RefreshBaskets />
      <div className="space-y-10">
        {unavailable && <Alert variant="info">Ce panier a déjà été réservé ou n’est plus disponible.</Alert>}
        <section aria-labelledby="mes-retraits">
          <h1 id="mes-retraits" className="mb-4 text-2xl font-bold">Mes retraits</h1>
          {mine.length === 0 && <p className="text-soft">Vous n’avez pas encore réservé de panier.</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {mine.map((basket) => {
              const code = basket.status === "RESERVE" && basket.pickupEnd > now ? basket.pickupCode : null;
              return (
                <Card key={basket.id}><CardContent className="space-y-3 pt-5">
                  <Badge>{basketStatus(basket.status, basket.pickupEnd, now)}</Badge>
                  <BasketDetails basket={basket} />
                  {code && <>
                    <p className="rounded-xl bg-chip px-4 py-3 text-chip-ink">Code à montrer à la boulangerie <strong className="block font-mono text-xl tracking-widest">{code}</strong></p>
                    <ActionForm action={cancelBasketAction.bind(null, basket.id, code)} submitLabel="Annuler ma réservation" variant="outline" />
                  </>}
                </CardContent></Card>
              );
            })}
          </div>
        </section>
        <section aria-labelledby="disponibles">
          <h2 id="disponibles" className="mb-4 text-2xl font-bold">Paniers disponibles</h2>
          {available.length === 0 && <p className="text-soft">Aucun panier disponible pour le moment.</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {available.map((basket) => (
              <Card key={basket.id}><CardContent className="space-y-3 pt-5">
                <BasketDetails basket={basket} />
                <ActionForm action={reserveBasketAction.bind(null, basket.id)} submitLabel="Réserver ce panier" />
              </CardContent></Card>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function BasketDetails({ basket }: { basket: {
  title: string; contents: string; quantity: string; priceCents: number; pickupStart: Date; pickupEnd: Date;
  bakery: { name: string; address: string; postalCode: string; city: string };
} }) {
  return (
    <>
      <h3 className="text-xl font-bold">{basket.title}</h3>
      <p className="whitespace-pre-line break-words text-soft">{basket.contents}</p>
      <p>{basket.quantity} · <strong>{basket.priceCents ? `${formatEuros(basket.priceCents)} en espèces au retrait` : "Gratuit"}</strong></p>
      <p><strong>{basket.bakery.name}</strong><br />{basket.bakery.address}, {basket.bakery.postalCode} {basket.bakery.city}</p>
      <p className="text-sm text-soft">Retrait du {formatDateTime(basket.pickupStart)} au {formatDateTime(basket.pickupEnd)}</p>
    </>
  );
}
