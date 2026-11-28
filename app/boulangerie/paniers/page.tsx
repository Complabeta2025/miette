import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
import { basketsEnabled } from "@/lib/features";
import { requireBakery } from "@/lib/session";
import { prisma } from "@/lib/db";
import { basketStatus } from "@/lib/domain/baskets";
import { formatDateTime, parisDay } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";
import { handOverBasketAction, publishBasketAction, withdrawBasketAction } from "@/app/paniers/actions";
import { RefreshBaskets } from "@/app/paniers/refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes paniers" };

export default async function BakeryBasketsPage() {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const now = new Date();
  const bakery = await prisma.bakery.findUniqueOrThrow({
    where: { id: user.bakeryId },
    select: {
      pickupWindowStart: true, pickupWindowEnd: true,
      baskets: { orderBy: { createdAt: "desc" }, select: {
        id: true, title: true, quantity: true, status: true, priceCents: true, pickupStart: true, pickupEnd: true,
        picker: { select: { name: true } },
      } },
    },
  });
  const day = parisDay(now);
  return (
    <div className="space-y-8">
      <RefreshBaskets />
      <section aria-labelledby="publier">
        <h1 id="publier" className="mb-4 text-2xl font-bold">Publier un panier</h1>
        <ActionForm action={publishBasketAction} submitLabel="Publier le panier">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="title">Nom du panier</Label><Input id="title" name="title" required maxLength={80} /></div>
            <div><Label htmlFor="quantity">Quantité dans le panier</Label><Input id="quantity" name="quantity" required maxLength={60} placeholder="Ex. 3 baguettes et 4 croissants" /></div>
            <div className="sm:col-span-2"><Label htmlFor="contents">Contenu et informations utiles au retrait</Label><Textarea id="contents" name="contents" required maxLength={1000} /></div>
            <div className="sm:col-span-2"><Label htmlFor="price">Prix total en euros (0 pour un don)</Label><Input id="price" name="price" type="number" min="0" max="9999.99" step="0.01" defaultValue="0" required /></div>
            <div><Label htmlFor="pickupStart">Début du retrait (heure de Paris)</Label><Input id="pickupStart" name="pickupStart" type="datetime-local" defaultValue={`${day}T${bakery.pickupWindowStart}`} required /></div>
            <div><Label htmlFor="pickupEnd">Fin du retrait (heure de Paris)</Label><Input id="pickupEnd" name="pickupEnd" type="datetime-local" defaultValue={`${day}T${bakery.pickupWindowEnd}`} required /></div>
          </div>
        </ActionForm>
      </section>
      <section aria-labelledby="mes-paniers">
        <h2 id="mes-paniers" className="mb-4 text-2xl font-bold">Mes paniers</h2>
        {bakery.baskets.length === 0 && <p className="text-soft">Aucun panier publié.</p>}
        <div className="space-y-3">
          {bakery.baskets.map((basket) => (
            <Card key={basket.id}><CardContent className="space-y-2 pt-5">
              <Badge>{basketStatus(basket.status, basket.pickupEnd, now)}</Badge>
              <h3 className="text-lg font-bold">{basket.title}</h3>
              <p>{basket.quantity} · {basket.priceCents ? formatEuros(basket.priceCents) : "Don"}</p>
              <p className="text-sm text-soft">Retrait du {formatDateTime(basket.pickupStart)} au {formatDateTime(basket.pickupEnd)}</p>
              {basket.picker && <p>Personne chargée du retrait · {basket.picker.name}</p>}
              {basket.status === "RESERVE" && basket.pickupStart <= now && basket.pickupEnd > now && (
                <ActionForm action={handOverBasketAction.bind(null, basket.id)} submitLabel="Confirmer la remise">
                  <Label htmlFor={`code-${basket.id}`}>Code de retrait présenté en boutique</Label>
                  <Input id={`code-${basket.id}`} name="code" maxLength={16} required autoComplete="off" />
                </ActionForm>
              )}
              {basket.pickupEnd > now && (basket.status === "DISPONIBLE" || basket.status === "RESERVE") && (
                <ActionForm action={withdrawBasketAction.bind(null, basket.id)} submitLabel="Retirer le panier" variant="outline" size="sm" />
              )}
            </CardContent></Card>
          ))}
        </div>
      </section>
    </div>
  );
}
