import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/action-form";
import { BasketRow } from "@/components/baskets/basket-row";
import { ConfirmAction } from "@/components/baskets/confirm-action";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { basketsEnabled } from "@/lib/features";
import { requireBakery } from "@/lib/session";
import { prisma } from "@/lib/db";
import { parisParts, parseBasketLines } from "@/lib/domain/baskets";
import { addDays, formatDayLong, formatDayShort, parisDay, parisTime } from "@/lib/domain/time";
import { centsToInput } from "@/lib/domain/pricing";
import { deleteBasketAction, handOverBasketAction, withdrawBasketAction } from "@/app/paniers/actions";
import { RefreshBaskets } from "@/app/paniers/refresh";
import { PublishBasketForm, type PublishBasketFormProps } from "./publish-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes paniers" };

export default async function BakeryBasketsPage({ searchParams }: { searchParams: Promise<{ modifier?: string }> }) {
  if (!basketsEnabled()) notFound();
  const user = await requireBakery();
  const editId = (await searchParams).modifier;
  const now = new Date();
  const bakery = await prisma.bakery.findUniqueOrThrow({
    where: { id: user.bakeryId },
    select: {
      pickupWindowStart: true, pickupWindowEnd: true,
      // Les paniers supprimés sont masqués de la liste (conservés côté serveur) ; le plus récent en premier
      baskets: { where: { deletedAt: null }, orderBy: { createdAt: "desc" }, select: {
        id: true, title: true, contents: true, quantity: true, status: true, priceCents: true, pickupStart: true, pickupEnd: true,
        picker: { select: { name: true } },
      } },
    },
  });
  const today = parisDay(now);
  const tomorrow = addDays(today, 1);
  const days = [{ value: today, label: "Aujourd’hui" }, { value: tomorrow, label: "Demain" }];

  // Modification : seulement un panier disponible, non réservé, dont le créneau n'est pas terminé
  const editable = (b: (typeof bakery.baskets)[number]) => b.status === "DISPONIBLE" && b.pickupEnd > now;
  const target = editId ? bakery.baskets.find((b) => b.id === editId && editable(b)) : undefined;
  let edit: PublishBasketFormProps["edit"];
  if (target) {
    const { lines, note } = parseBasketLines(target.contents);
    const start = parisParts(target.pickupStart);
    const end = parisParts(target.pickupEnd);
    if (!days.some((d) => d.value === start.day)) days.push({ value: start.day, label: formatDayShort(start.day) });
    edit = {
      id: target.id,
      title: target.title,
      items: Object.fromEntries(lines.map((l) => [l.category, { qty: l.qty, unit: l.unit }])),
      mode: target.priceCents > 0 ? "VENTE" : "DON",
      priceText: target.priceCents > 0 ? centsToInput(target.priceCents) : "",
      day: start.day,
      start: start.time,
      end: end.day === start.day ? end.time : "23:59",
      name: target.title,
      note,
    };
  }

  return (
    <div className="space-y-12 lg:space-y-16">
      <RefreshBaskets />
      <div id="publier" className="scroll-mt-28">
        {target && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-chip px-4 py-3 text-sm text-chip-ink">
            <span>Vous modifiez le panier « <b>{target.title}</b> ».</span>
            <Link href="/boulangerie/paniers" className="font-semibold underline">Annuler la modification</Link>
          </div>
        )}
        {editId && !target ? (
          <div className="space-y-4 rounded-2xl bg-chip px-4 py-5 text-sm text-chip-ink" role="status">
            <p>Ce panier ne peut plus être modifié : il est réservé, retiré, récupéré, supprimé ou son créneau est terminé.</p>
            <Link href="/boulangerie/paniers" className={buttonVariants({ variant: "outline", size: "sm" })}>Publier un nouveau panier</Link>
          </div>
        ) : (
        <PublishBasketForm
          key={edit?.id ?? "nouveau"}
          weekdayLabel={formatDayLong(today)}
          windowStart={bakery.pickupWindowStart}
          windowEnd={bakery.pickupWindowEnd}
          days={days}
          defaultDay={parisTime(now) < bakery.pickupWindowEnd ? today : tomorrow}
          edit={edit}
        />
        )}
      </div>
      <section aria-labelledby="mes-paniers" className="scroll-mt-28">
        <h2 id="mes-paniers" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Mes paniers</h2>
        {bakery.baskets.length === 0 && <p className="mt-4 text-sm text-soft">Aucun panier publié.</p>}
        <ul className="mt-2 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-16 lg:divide-y-0">
          {bakery.baskets.map((basket) => {
            const open = basket.pickupEnd > now;
            const reserved = basket.status === "RESERVE";
            return (
              <li key={basket.id} className="py-5 lg:border-b lg:border-line">
                <BasketRow basket={{ ...basket, pickerName: basket.picker?.name }} now={now}>
                  {reserved && basket.pickupStart <= now && open && (
                    <ActionForm action={handOverBasketAction.bind(null, basket.id)} submitLabel="Confirmer la remise" className="pt-2" size="lg">
                      <Label htmlFor={`code-${basket.id}`}>Code de retrait présenté en boutique</Label>
                      <input id={`code-${basket.id}`} name="code" maxLength={16} required autoComplete="off" autoCapitalize="characters" spellCheck={false} className="h-12 w-full rounded-full border border-stone-300 bg-white px-5 font-mono text-lg uppercase tracking-widest text-ink focus:border-ink focus:outline-none focus-visible:outline-none" />
                    </ActionForm>
                  )}
                  <div className="flex flex-wrap items-start gap-2 pt-1">
                    {editable(basket) && (
                      <Link href={`/boulangerie/paniers?modifier=${basket.id}#publier`} className={buttonVariants({ variant: "outline", size: "sm" })}>Modifier</Link>
                    )}
                    {open && basket.status === "DISPONIBLE" && (
                      <ActionForm action={withdrawBasketAction.bind(null, basket.id, false)} submitLabel="Retirer" variant="outline" size="sm" className="[&>button]:mt-0" />
                    )}
                    {open && reserved && (
                      <ConfirmAction
                        action={withdrawBasketAction.bind(null, basket.id, true)}
                        label="Retirer"
                        question={`Ce panier est réservé par ${basket.picker?.name ?? "un client"}. Le retirer annule sa réservation. Confirmer ?`}
                        confirmLabel="Oui, retirer"
                      />
                    )}
                    {(basket.status === "DISPONIBLE" || basket.status === "RETIRE") && (
                      <ConfirmAction
                        action={deleteBasketAction.bind(null, basket.id)}
                        label="Supprimer"
                        question="Supprimer ce panier de votre liste ? Il ne sera plus proposé aux clients ; sa trace est conservée."
                        confirmLabel="Oui, supprimer"
                      />
                    )}
                  </div>
                </BasketRow>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
