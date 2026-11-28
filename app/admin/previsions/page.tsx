import { notFound } from "next/navigation";
import { forecastEnabled } from "@/lib/features";
import { forecastAccuracy } from "@/lib/services/forecast";
import { MIN_DAYS, MODEL_LABELS, TARGET_MAE_KG } from "@/lib/domain/forecast";
import { PageTitle } from "@/components/admin/page-title";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Précision des prévisions" };

const NB = " ";
const kg = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}${NB}kg`);

export default async function ForecastAccuracyPage() {
  if (!forecastEnabled()) notFound();
  const rows = await forecastAccuracy();
  const reached = rows.filter((r) => r.status === "cible_atteinte").length;
  return (
    <div className="space-y-5">
      <PageTitle title="Précision des prévisions" />
      <p className="max-w-3xl text-sm leading-relaxed text-soft">
        Objectif&nbsp;: une erreur moyenne d’au plus <b className="text-ink">{TARGET_MAE_KG.toLocaleString("fr-FR")}{NB}kg</b> par jour et par boulangerie. La précision affichée est
        mesurée, jamais promise&nbsp;: <b className="text-ink">rétro-test</b> = chaque jour récent est re-prédit avec les seules données qui le précédaient ;
        <b className="text-ink"> publiées</b> = écart réel entre les prévisions affichées aux boulangers et ce qui a été constaté ensuite.
        Objectif atteint pour <b className="text-ink">{reached} boulangerie{reached > 1 ? "s" : ""} sur {rows.length}</b>.
      </p>
      <Card>
        <CardContent className="overflow-x-auto pt-5">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-[0.06em] text-mute">
                <th className="py-2 font-semibold">Boulangerie</th>
                <th className="font-semibold">Historique</th>
                <th className="font-semibold">Modèle retenu</th>
                <th className="text-right font-semibold">Erreur (rétro-test)</th>
                <th className="text-right font-semibold">Semaine dernière répétée</th>
                <th className="text-right font-semibold">Erreur (publiées)</th>
                <th className="pl-5 font-semibold">Objectif</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.bakeryId} className="border-b border-line/70">
                  <td className="py-3 font-semibold">{r.name}</td>
                  <td>{r.historyDays}{NB}j{r.historyDays < MIN_DAYS && <span className="text-mute"> (min. {MIN_DAYS})</span>}</td>
                  <td className="text-soft">{r.model ? MODEL_LABELS[r.model] : "—"}</td>
                  <td className="text-right font-semibold">{kg(r.backtestMae === null ? null : Math.round(r.backtestMae * 100) / 100)}</td>
                  <td className="text-right text-soft">{kg(r.naiveMae === null ? null : Math.round(r.naiveMae * 100) / 100)}{r.gainPct !== null && r.gainPct > 0 && <span className="text-ok"> (−{r.gainPct}{NB}%)</span>}</td>
                  <td className="text-right">{r.publishedN ? `${kg(Math.round((r.publishedMae ?? 0) * 100) / 100)} · ${r.publishedN}${NB}jour${r.publishedN > 1 ? "s" : ""}` : "—"}</td>
                  <td className="pl-5">
                    {r.status === "cible_atteinte" ? <Badge variant="success">Atteint</Badge> : r.status === "insuffisant" ? <Badge>Pas assez de données</Badge> : <Badge variant="warning">En progression</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <p className="max-w-3xl text-xs leading-relaxed text-mute">
        Signaux utilisés&nbsp;: jour de la semaine, tendance des dernières semaines, température maximale, pluie, jours fériés, veilles de fériés et ponts. Météo&nbsp;: Open-Meteo (gratuit, sans clé, sans traceur ;
        seule une position arrondie à environ 1&nbsp;km est envoyée). Sans météo, le modèle se rabat sur les habitudes. En démonstration, la météo et les volumes sont fictifs.
      </p>
    </div>
  );
}
