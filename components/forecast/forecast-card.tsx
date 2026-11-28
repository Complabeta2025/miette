import { CATEGORY_LABELS, type CategoryCode } from "@/lib/domain/types";
import { MIN_DAYS, MODEL_LABELS, TARGET_MAE_KG } from "@/lib/domain/forecast";
import { formatDayLong } from "@/lib/domain/time";
import type { BakeryForecast } from "@/lib/services/forecast";
import { Badge } from "@/components/ui/badge";

const NB = " ";
const kg = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${NB}kg`;
const signed = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${NB}kg`;

/** Carte de prévision : le chiffre, ce qui l'explique, et surtout la précision réellement constatée */
export function ForecastCard({ f }: { f: BakeryForecast }) {
  const r = f.result;
  const dayLabel = `${f.isTomorrow ? "demain, " : ""}${formatDayLong(f.targetDay)}`;

  if (r.status === "insuffisant" || r.kgRounded === null) {
    const have = MIN_DAYS - r.missingDays;
    return (
      <section aria-labelledby="prev-titre" className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Prévision des invendus</p>
        <h2 id="prev-titre" className="mt-2 text-2xl font-extrabold leading-tight text-ink">
          Encore {r.missingDays} jour{r.missingDays > 1 ? "s" : ""} de déclarations
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-soft">
          Pour prévoir sérieusement, il faut au moins {MIN_DAYS} jours d’historique. Déclarez vos invendus chaque soir (même « rien aujourd’hui ») : la prévision apparaîtra d’elle-même.
        </p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuemin={0} aria-valuemax={MIN_DAYS} aria-valuenow={have}>
          <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round((have / MIN_DAYS) * 100)}%` }} />
        </div>
        <p className="mt-2 text-xs text-mute">{have} / {MIN_DAYS} jours</p>
      </section>
    );
  }

  const reached = r.status === "cible_atteinte";
  const parts = (Object.entries(f.byCategory) as [CategoryCode, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <section aria-labelledby="prev-titre" className="rounded-2xl border border-line bg-white p-6 lg:p-10">
      <div className="lg:columns-2 lg:gap-16 [&>*]:break-inside-avoid">
      <div className="flex flex-col items-start gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute first-letter:uppercase">Prévision · {dayLabel}</p>
        <Badge variant={reached ? "success" : "warning"}>{reached ? `Objectif ±${TARGET_MAE_KG.toLocaleString("fr-FR")}${NB}kg atteint` : `Objectif ±${TARGET_MAE_KG.toLocaleString("fr-FR")}${NB}kg : en progression`}</Badge>
      </div>

      <h2 id="prev-titre" className="mt-3 text-[44px] font-extrabold leading-none tracking-tight text-ink lg:text-7xl">
        {kg(r.kgRounded)}
      </h2>
      <p className="mt-1 text-sm text-soft">d’invendus attendus · fourchette probable {kg(r.lowKg!)} à {kg(r.highKg!)}</p>

      {/* Précision réellement mesurée */}
      <div className="mt-5 rounded-xl bg-stone-100 px-4 py-3 text-xs leading-relaxed text-soft">
        <b className="font-semibold text-ink">Précision constatée sur vos {r.backtestDays} derniers jours&nbsp;: ±{kg(Math.round(r.maeKg! * 10) / 10)} en moyenne.</b>{" "}
        {r.gainPct !== null && r.gainPct > 0 && <>C’est {r.gainPct}&nbsp;% mieux que de refaire la semaine dernière. </>}
        {reached
          ? "Votre historique est assez riche pour tenir l’objectif."
          : `L’objectif de ±${TARGET_MAE_KG.toLocaleString("fr-FR")}${NB}kg n’est pas encore tenu : la prévision s’affine à mesure que l’historique s’allonge (il faut en général plusieurs mois de déclarations régulières).`}
      </div>

      {/* Pourquoi */}
<div>      <h3 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Pourquoi ce chiffre</h3>
      <ul className="mt-2 divide-y divide-line text-sm">
        {r.drivers.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-4 py-2">
            <span className="text-soft">{d.label}</span>
            {d.kg === null ? <span className="font-semibold text-ink">{kg(r.kg! - r.drivers.reduce((s, x) => s + (x.kg ?? 0), 0))}</span> : <span className={d.kg < 0 ? "font-semibold text-ok" : "font-semibold text-accent"}>{signed(d.kg)}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-mute">
        {f.targetWeather ? `Météo prévue : ${Math.round(f.targetWeather.tempMaxC)}${NB}°C max, ${f.targetWeather.precipMm > 0 ? `pluie ${f.targetWeather.precipMm.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${NB}mm` : "pas de pluie"}.` : "Météo indisponible : prévision fondée sur vos habitudes."}
      </p></div>

      {/* Par catégorie */}
      {parts.length > 0 && (
        <div>
          <h3 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Répartition probable</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {parts.map(([c, v]) => (
              <li key={c} className="rounded-full bg-chip px-3 py-1 text-xs font-semibold text-chip-ink">
                {CATEGORY_LABELS[c]} {kg(v)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Conseil */}
      <div className="mt-6 rounded-xl border border-line p-4">
        <h3 className="text-sm font-semibold text-ink">Pour limiter le gaspillage</h3>
        {f.cutKg > 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-soft">
            Produire environ <b className="text-ink">{kg(f.cutKg)} de moins</b> que d’habitude. C’est une réduction prudente (80&nbsp;% de l’excédent attendu) pour ne pas risquer la rupture.
            {f.production && <> Soit environ <b className="text-ink">{kg(f.production.adviceKg)}</b> au lieu de {kg(f.production.usualKg)}.</>}
          </p>
        ) : (
          <p className="mt-1 text-sm leading-relaxed text-soft">Les invendus attendus sont très faibles : gardez votre production habituelle.</p>
        )}
        {!f.production && f.cutKg > 0 && (
          <p className="mt-2 text-xs text-mute">Indiquez votre production moyenne dans « Historique » pour obtenir une quantité à produire précise.</p>
        )}
      </div>

      </div>
      <p className="mt-5 text-[11px] leading-relaxed text-mute">
        Méthode&nbsp;: {MODEL_LABELS[r.model!].toLowerCase()}, choisie parce qu’elle s’est le moins trompée sur vos derniers jours. Calculée à partir de vos propres déclarations et pesées
        {f.weatherAvailable ? ", de la météo et du calendrier" : " et du calendrier"}. Une prévision reste une aide à la décision, pas une garantie.
      </p>
    </section>
  );
}
