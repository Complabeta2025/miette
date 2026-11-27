import Link from "next/link";
import { prisma } from "@/lib/db";
import { dashboardStats, declarationStatus } from "@/lib/services/admin-stats";
import { addDays, formatDayShort, parisDay } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { CATEGORIES, CATEGORY_LABELS, DESTINATION_TYPE_LABELS } from "@/lib/domain/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Kpi } from "@/components/admin/kpi";
import { PageTitle } from "@/components/admin/page-title";
import { KgBarChart } from "@/components/charts/bar-chart";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tableau de bord" };

const PERIODS = [7, 30, 90];
const CAT_COLORS = { PAIN: "#9a5512", VIENNOISERIE: "#d6a76a", PATISSERIE: "#c2410c", AUTRE: "#78716c" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ jours?: string }> }) {
  const sp = await searchParams;
  const period = PERIODS.includes(Number(sp.jours)) ? Number(sp.jours) : 30;
  const today = parisDay();
  const from = addDays(today, -(period - 1));
  const [s, decl, openIssues] = await Promise.all([
    dashboardStats(from, today),
    declarationStatus(today),
    prisma.issue.count({ where: { status: "OUVERT" } }),
  ]);
  const unassigned = s.byDestination.find((d) => d.type === null)?.kg ?? 0;
  const declared = decl.filter((d) => d.status !== "MANQUANTE").length;

  return (
    <div className="space-y-6">
      <PageTitle title="Tableau de bord">
        <nav aria-label="Période" className="flex gap-1">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/admin?jours=${p}`}
              aria-current={p === period ? "page" : undefined}
              className={cn("rounded-lg px-3 py-2 text-sm font-semibold", p === period ? "bg-stone-900 text-white" : "bg-white text-stone-900 border border-stone-300")}
            >
              {p} jours
            </Link>
          ))}
        </nav>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Collecté" value={formatKg(s.totalKg)} hint={`${period} derniers jours`} />
        <Kpi label="Tournées" value={String(s.routeCount)} hint={`${s.totalKm.toLocaleString("fr-FR")} km parcourus`} />
        <Kpi label="Efficacité" value={s.kgPerKm === null ? "—" : `${s.kgPerKm.toLocaleString("fr-FR")} kg/km`} />
        <Kpi label="CO₂ évité (estim.)" value={`${s.co2Kg.toLocaleString("fr-FR")} kg`} hint={`Hypothèse : ${s.co2Factor.toLocaleString("fr-FR")} kg CO₂e / kg`} />
        <Kpi label="Aujourd'hui" value={`${declared}/${decl.length}`} hint="boulangeries ont déclaré" />
      </div>

      {(openIssues > 0 || unassigned > 0) && (
        <div className="flex flex-wrap gap-2">
          {openIssues > 0 && (
            <Link href="/admin/signalements" className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">
              {openIssues} signalement{openIssues > 1 ? "s" : ""} ouvert{openIssues > 1 ? "s" : ""} →
            </Link>
          )}
          {unassigned > 0 && (
            <Link href="/admin/affectation" className="rounded-xl border-2 border-blue-300 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-950">
              {formatKg(unassigned)} sans destination → affecter
            </Link>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Kg collectés par jour et par catégorie</CardTitle>
        </CardHeader>
        <CardContent>
          <KgBarChart
            height={300}
            data={s.daily.map((d) => ({ ...d, label: formatDayShort(String(d.day)) }))}
            xKey="label"
            series={CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABELS[c], color: CAT_COLORS[c], stackId: "cat" }))}
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Par boulangerie</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-stone-300"><th className="py-2">Boulangerie</th><th>Passages</th><th className="text-right">Kg</th><th className="text-right">Moy./passage</th></tr>
              </thead>
              <tbody>
                {s.byBakery.map((b) => (
                  <tr key={b.id} className="border-b border-stone-100">
                    <td className="py-2 font-semibold">{b.name}</td>
                    <td>{b.stops}</td>
                    <td className="text-right">{formatKg(b.kg)}</td>
                    <td className="text-right">{b.stops ? formatKg(Math.round((b.kg / b.stops) * 10) / 10) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Par catégorie</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-sm">
                {CATEGORIES.map((c) => (
                  <li key={c} className="flex justify-between"><span>{CATEGORY_LABELS[c]}</span><strong>{formatKg(Math.round(s.byCategory[c] * 10) / 10)}</strong></li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Par destination</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-sm">
                {s.byDestination.map((d) => (
                  <li key={d.type ?? "none"} className="flex justify-between">
                    <span>{d.type ? DESTINATION_TYPE_LABELS[d.type] : "Non affecté"}</span>
                    <strong>{formatKg(d.kg)}</strong>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Déclarations du jour</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {decl.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded-xl border border-stone-200 p-3 text-sm">
                <span className="font-semibold">{d.name}</span>
                {d.status === "DECLAREE" && <Badge variant="success">{formatKg(d.kg)}</Badge>}
                {d.status === "RIEN" && <Badge>Rien</Badge>}
                {d.status === "MANQUANTE" && <Badge variant={d.closed ? "default" : "warning"}>{d.closed ? "Fermée" : "En attente"}</Badge>}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
