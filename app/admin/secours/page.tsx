import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { DayPicker } from "@/components/admin/day-picker";
import { dayToDate, formatDayLong, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { formatEuros } from "@/lib/domain/pricing";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plan de secours" };

/**
 * Liste minimale imprimable pour le jour de tournée (panne de l'application ou du téléphone) :
 * ordre, adresses, créneaux, téléphones, charges estimées et espèces prévues, avec colonnes à remplir à la main.
 * Les pesées et espèces notées sur papier sont ressaisies ensuite via « Saisir » (tracé au nom de l'administrateur).
 */
export default async function BackupPlanPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const sp = await searchParams;
  const day = sp.jour && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : parisDay();
  const routes = await prisma.route.findMany({
    where: { date: dayToDate(day) },
    include: { collector: { include: { user: true } }, stops: { orderBy: { order: "asc" }, include: { bakery: true } } },
  });
  const sales = await prisma.pickupDeclaration.groupBy({ by: ["bakeryId"], where: { date: dayToDate(day), mode: "VENTE" }, _sum: { totalPriceCents: true } });
  const saleOf = new Map(sales.map((s) => [s.bakeryId, s._sum.totalPriceCents ?? 0]));
  return (
    <div className="space-y-6">
      <PageTitle title={`Plan de secours — ${formatDayLong(day)}`}>
        <DayPicker day={day} action="/admin/secours" />
        <PrintButton />
      </PageTitle>
      <p className="text-sm text-stone-700 print:hidden">
        À imprimer ou garder hors ligne le matin de la tournée. Après la tournée, ressaisissez chaque arrêt avec « Saisir » pour rapprocher pesées et espèces.
      </p>
      {routes.length === 0 && <p>Aucune tournée pour ce jour.</p>}
      {routes.map((r) => (
        <section key={r.id} className="break-inside-avoid">
          <h2 className="mb-2 text-lg font-bold">{r.collector.user.name} · capacité {formatKg(r.collector.capacityKg)}</h2>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-stone-400">
                <th className="py-1 pr-2">#</th><th className="pr-2">Boutique</th><th className="pr-2">Adresse · créneau</th><th className="pr-2">Tél.</th>
                <th className="pr-2">Estimé</th><th className="pr-2">Espèces prévues</th><th className="pr-2">Pesé (kg)</th><th className="pr-2">Espèces remises</th><th className="print:hidden"></th>
              </tr>
            </thead>
            <tbody>
              {r.stops.map((s) => (
                <tr key={s.id} className="border-b border-stone-300 align-top">
                  <td className="py-2 pr-2 font-bold">{s.status === "REPORTE" ? "—" : `${s.order}${r.stops.some((x) => x.trip > 1) ? ` (rot. ${s.trip})` : ""}`}</td>
                  <td className="pr-2 font-semibold">{s.bakery.name}{s.status === "REPORTE" && <span className="block text-xs font-normal">REPORTÉ : ne pas passer</span>}{s.status === "ANNULE" && <span className="block text-xs font-normal">ANNULÉ</span>}</td>
                  <td className="pr-2">{s.bakery.address}, {s.bakery.postalCode}<br />{s.bakery.pickupWindowStart}–{s.bakery.pickupWindowEnd}</td>
                  <td className="pr-2 whitespace-nowrap">{s.bakery.phone ?? "—"}</td>
                  <td className="pr-2 whitespace-nowrap">{formatKg(s.estimatedKg)}</td>
                  <td className="pr-2 whitespace-nowrap">{(saleOf.get(s.bakeryId) ?? 0) > 0 ? formatEuros(saleOf.get(s.bakeryId)!) : "don"}</td>
                  <td className="w-24 border-l border-stone-300"></td>
                  <td className="w-24 border-l border-stone-300"></td>
                  <td className="pl-2 print:hidden">
                    {s.status !== "REPORTE" && s.status !== "ANNULE" && <a className="font-semibold underline" href={`/admin/secours/arret/${s.id}`}>Saisir</a>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ))}
    </div>
  );
}
