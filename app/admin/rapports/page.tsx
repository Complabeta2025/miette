import { prisma } from "@/lib/db";
import { monthLabel, monthRange } from "@/lib/domain/csv";
import { dayToDate, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { PageTitle } from "@/components/admin/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rapports PDF" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const sp = await searchParams;
  const mois = sp.mois && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mois) ? sp.mois : parisDay().slice(0, 7);
  const { from, to } = monthRange(mois);
  const bakeries = await prisma.bakery.findMany({ orderBy: { name: "asc" } });
  const totals = await prisma.collection.groupBy({
    by: ["stopId"],
    where: { stop: { route: { date: { gte: dayToDate(from), lte: dayToDate(to) } } } },
    _sum: { actualWeightKg: true },
  });
  const stops = await prisma.pickupStop.findMany({ where: { id: { in: totals.map((t) => t.stopId) } }, select: { id: true, bakeryId: true } });
  const byBakery = new Map<string, number>();
  for (const t of totals) {
    const b = stops.find((s) => s.id === t.stopId)!.bakeryId;
    byBakery.set(b, (byBakery.get(b) ?? 0) + (t._sum.actualWeightKg ?? 0));
  }

  return (
    <div className="space-y-4">
      <PageTitle title={`Récapitulatifs mensuels — ${monthLabel(mois)}`}>
        <form action="/admin/rapports" className="flex items-end gap-2">
          <div><Label htmlFor="mois" className="sr-only">Mois</Label><Input id="mois" type="month" name="mois" defaultValue={mois} className="h-10" /></div>
          <Button type="submit" variant="outline" size="sm" className="h-10">Afficher</Button>
        </form>
      </PageTitle>
      <p className="text-sm text-stone-700">
        Un PDF par boulangerie : volumes par catégorie et par destination, détail des passages et traçabilité. Mention « document informatif, non fiscal ».
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bakeries.map((b) => (
          <Card key={b.id}>
            <CardContent className="flex items-center justify-between gap-2 pt-4">
              <div>
                <p className="font-bold">{b.name}</p>
                <p className="text-sm text-stone-700">{formatKg(Math.round((byBakery.get(b.id) ?? 0) * 10) / 10)} ce mois-ci</p>
              </div>
              <a href={`/api/admin/rapports/${b.id}?mois=${mois}`} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700">
                PDF
              </a>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
