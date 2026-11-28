import { CATEGORY_LABELS, STOP_REASONS, STOP_STATUS_LABELS } from "@/lib/domain/types";
import { formatEuros } from "@/lib/domain/pricing";
import { forecastEnabled } from "@/lib/features";
import { requireBakery } from "@/lib/session";
import { bakeryHistory } from "@/lib/services/bakery-stats";
import { formatDayLong, formatDayShort } from "@/lib/domain/time";
import { formatKg } from "@/lib/domain/conversion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KgBarChart } from "@/components/charts/bar-chart";
import { ProductionForm } from "./production-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Historique" };

export default async function HistoryPage() {
  const user = await requireBakery();
  const h = await bakeryHistory(user.bakeryId);
  const trendLabel =
    h.trend === null ? "—" : `${h.trend > 0 ? "+" : ""}${h.trend} %`;

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <h1 className="text-2xl font-bold lg:col-span-2">Historique</h1>
      <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-stone-700">Collecté sur 4 semaines</p>
            <p className="text-2xl font-extrabold">{formatKg(h.last4)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-stone-700">Tendance vs 4 semaines avant</p>
            <p className={`text-2xl font-extrabold ${h.trend !== null && h.trend > 0 ? "text-amber-800" : "text-green-800"}`}>
              {trendLabel}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Volume par semaine</CardTitle>
        </CardHeader>
        <CardContent>
          <KgBarChart
            data={h.weekly.map((w) => ({ semaine: formatDayShort(w.week), declared: w.declared, collected: w.collected }))}
            xKey="semaine"
            series={[
              { key: "declared", label: "Déclaré (estimé)", color: "#E9B26B" },
              { key: "collected", label: "Collecté (pesé)", color: "#1E1A16" },
            ]}
          />
          <p className="mt-1 text-xs text-stone-600">Semaines commençant le lundi indiqué.</p>
        </CardContent>
      </Card>

      {forecastEnabled() && (
      <Card>
        <CardHeader>
          <CardTitle>Taux d&apos;invendus</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {h.bakery.avgDailyProductionKg ? (
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Taux d&apos;invendus par semaine</caption>
              <thead>
                <tr className="border-b"><th className="py-1">Semaine du</th><th>Invendus</th><th>Taux</th></tr>
              </thead>
              <tbody>
                {h.weekly.map((w) => (
                  <tr key={w.week} className="border-b border-stone-100">
                    <td className="py-1">{formatDayShort(w.week)}</td>
                    <td>{formatKg(w.collected || w.declared)}</td>
                    <td className="font-semibold">{w.rate === null ? "—" : `${w.rate.toLocaleString("fr-FR")} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-stone-700">Indiquez votre production moyenne pour suivre l&apos;évolution de votre taux d&apos;invendus.</p>
          )}
          <ProductionForm value={h.bakery.avgDailyProductionKg} />
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>14 derniers jours (volumes déclarés et pesés)</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-stone-100">
            {h.recent.map((r) => (
              <li key={r.day} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="inline-block first-letter:uppercase">{formatDayLong(r.day)}</span>
                <span className="text-right">
                  <span className="font-semibold">
                    {r.closed
                      ? "Fermeture exceptionnelle"
                      : r.nothing
                        ? "Rien à remettre"
                        : `${formatKg(Math.round(r.declared * 10) / 10)} déclarés · ${formatKg(Math.round(r.collected * 10) / 10)} pesés`}
                  </span>
                  {r.stopStatus && r.stopStatus !== "A_FAIRE" && (
                    <span className="block text-xs text-soft">
                      {STOP_STATUS_LABELS[r.stopStatus]}
                      {r.categories.length > 0 && ` · ${r.categories.map((c) => CATEGORY_LABELS[c]).join(", ")}`}
                      {r.reason && ` · ${STOP_REASONS[r.reason] ?? r.reason}`}
                      {r.cashReceivedCents !== null && ` · espèces reçues ${formatEuros(r.cashReceivedCents)}`}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
