import { prisma } from "@/lib/db";
import { collectionRows } from "@/lib/services/exports";
import { addDays, formatDateTime, formatDayShort, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { formatEuros } from "@/lib/domain/pricing";
import { PageTitle } from "@/components/admin/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";

export const dynamic = "force-dynamic";
export const metadata = { title: "Collectes" };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ du?: string; au?: string; boulangerie?: string }> }) {
  const sp = await searchParams;
  const to = sp.au && DAY.test(sp.au) ? sp.au : parisDay();
  const from = sp.du && DAY.test(sp.du) ? sp.du : addDays(to, -6);
  const bakeryId = sp.boulangerie || null;
  const [rows, bakeries] = await Promise.all([
    collectionRows({ from, to, bakeryId }),
    prisma.bakery.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const total = rows.reduce((s, r) => s + r.actualKg, 0);
  const sales = rows.reduce((s, r) => s + (r.totalPriceCents ?? 0), 0);
  const qs = new URLSearchParams({ du: from, au: to, ...(bakeryId ? { boulangerie: bakeryId } : {}) });

  return (
    <div className="space-y-4">
      <PageTitle title="Collectes et traçabilité" />
      <form className="flex flex-wrap items-end gap-3" action="/admin/collectes">
        <div><Label htmlFor="du">Du</Label><Input id="du" type="date" name="du" defaultValue={from} className="h-10" /></div>
        <div><Label htmlFor="au">Au</Label><Input id="au" type="date" name="au" defaultValue={to} className="h-10" /></div>
        <div>
          <Label htmlFor="boulangerie">Boulangerie</Label>
          <Select id="boulangerie" name="boulangerie" defaultValue={bakeryId ?? ""} className="h-10">
            <option value="">Toutes</option>
            {bakeries.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="outline" className="h-10">Filtrer</Button>
        <a href={`/api/admin/export?${qs}`} className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700" download>
          Exporter en CSV
        </a>
      </form>
      <p className="text-sm text-stone-700">{rows.length} ligne(s) · {formatKg(Math.round(total * 10) / 10)} · ventes {formatEuros(sales)}</p>
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead>
              <tr className="border-b border-stone-300">
                <th className="py-2">Date</th><th>Boulangerie</th><th>Collecteur</th><th>Statut</th><th>Catégorie</th><th className="text-right">Estimé</th><th className="text-right">Réel</th><th>Don / vente</th><th>Destination</th><th>Heure</th><th>Temp.</th><th>Contrôle</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 300).map((r) => (
                <tr key={r.id} className="border-b border-stone-100">
                  <td className="py-1.5">{formatDayShort(r.day)}</td>
                  <td>{r.bakery}</td>
                  <td>{r.collector}</td>
                  <td>{r.status}</td>
                  <td>{r.category ?? "—"}</td>
                  <td className="text-right">{r.estimatedKg !== null ? formatKg(r.estimatedKg) : "—"}</td>
                  <td className="text-right font-semibold">{formatKg(r.actualKg)}</td>
                  <td>{r.mode === "Vente" ? `Vente ${r.totalPriceCents !== null ? formatEuros(r.totalPriceCents) : ""}` : r.mode ?? "—"}</td>
                  <td>{r.destination ?? <span className="text-amber-800">à affecter</span>}</td>
                  <td>{r.collectedAt ? formatDateTime(r.collectedAt).split(" ").at(-1) : "—"}</td>
                  <td>{r.temperatureC !== null ? `${r.temperatureC} °C` : "—"}</td>
                  <td>{r.visualCheckOk === null ? "—" : r.visualCheckOk ? "conforme" : "⚠ non conforme"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 300 && <p className="mt-2 text-sm">Affichage limité à 300 lignes — l&apos;export CSV contient tout.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
