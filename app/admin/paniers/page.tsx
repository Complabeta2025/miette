import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/page-title";
import { basketsEnabled } from "@/lib/features";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { basketStatus } from "@/lib/domain/baskets";
import { formatDateTime } from "@/lib/domain/time";
import { RefreshBaskets } from "@/app/paniers/refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paniers publiés" };

export default async function AdminBasketsPage() {
  if (!basketsEnabled()) notFound();
  await requireRole("ADMIN");
  const baskets = await prisma.basket.findMany({
    orderBy: { createdAt: "desc" }, select: {
      id: true, title: true, quantity: true, status: true, pickupEnd: true, deletedAt: true,
      bakery: { select: { name: true } }, picker: { select: { name: true } },
    },
  });
  return (
    <div className="space-y-5">
      <RefreshBaskets />
      <PageTitle title="Paniers publiés" />
      {baskets.length === 0 && <p className="text-soft">Aucun panier publié.</p>}
      <ul className="space-y-3">
        {baskets.map((basket) => (
          <li key={basket.id} className="rounded-2xl border border-line bg-white p-4">
            <strong>{basket.title}</strong> · {basket.bakery.name}
            <p>{basket.quantity} · {basketStatus(basket.status, basket.pickupEnd)}{basket.deletedAt ? " (supprimé de la liste de la boulangerie, conservé)" : ""} · Retrait jusqu’au {formatDateTime(basket.pickupEnd)}</p>
            {basket.picker && <p>Personne chargée du retrait · {basket.picker.name}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
