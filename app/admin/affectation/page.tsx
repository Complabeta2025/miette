import { prisma } from "@/lib/db";
import { dayToDate, formatDayLong, parisDay } from "@/lib/domain/time";
import { CATEGORY_LABELS, DESTINATION_TYPE_LABELS } from "@/lib/domain/types";
import { formatKg } from "@/lib/domain/conversion";
import { PageTitle } from "@/components/admin/page-title";
import { DayPicker } from "@/components/admin/day-picker";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { autoAssign, saveAssignments } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Affectation des collectes" };

export default async function AssignPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const sp = await searchParams;
  const day = sp.jour && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : parisDay();
  const [rows, dests] = await Promise.all([
    prisma.collection.findMany({
      where: { stop: { route: { date: dayToDate(day) } } },
      include: { stop: { include: { bakery: true } } },
      orderBy: [{ stop: { order: "asc" } }, { category: "asc" }],
    }),
    prisma.destination.findMany({ where: { active: true }, orderBy: [{ type: "asc" }, { name: "asc" }] }),
  ]);
  const total = rows.reduce((s, r) => s + r.actualWeightKg, 0);
  const missing = rows.filter((r) => !r.destinationId).length;

  return (
    <div className="space-y-4">
      <PageTitle title={`Affectation — ${formatDayLong(day)}`}>
        <DayPicker day={day} action="/admin/affectation" />
      </PageTitle>
      <p className="text-sm text-stone-700">
        {rows.length} collecte(s) · {formatKg(Math.round(total * 10) / 10)} · {missing} sans destination. Le poids réel peut être corrigé ici (chaque modification est journalisée).
      </p>
      {missing > 0 && (
        <ActionForm action={autoAssign} submitLabel="Pré-remplir les destinations manquantes" variant="outline" size="sm">
          <input type="hidden" name="day" value={day} />
          <p className="text-xs text-stone-600">Règles : pain → transformateur, viennoiserie/pâtisserie → association, « autre » ou contrôle visuel non conforme → méthanisation.</p>
        </ActionForm>
      )}
      {rows.length === 0 ? (
        <p>Aucune collecte pesée ce jour-là.</p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-4">
            <ActionForm action={saveAssignments} submitLabel="Enregistrer les affectations" size="lg">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-300"><th className="py-2">Boulangerie</th><th>Catégorie</th><th>Contrôle</th><th>Poids réel (kg)</th><th>Destination</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={`border-b border-stone-100 ${r.destinationId ? "" : "bg-amber-50"}`}>
                      <td className="py-2 font-semibold">
                        <input type="hidden" name="collectionId" value={r.id} />
                        {r.stop.bakery.name}
                      </td>
                      <td>{CATEGORY_LABELS[r.category]}</td>
                      <td>{r.stop.visualCheckOk === false ? "⚠ non conforme" : r.stop.temperatureC !== null ? `${r.stop.temperatureC} °C` : "—"}</td>
                      <td>
                        <Input name={`kg_${r.id}`} defaultValue={r.actualWeightKg} inputMode="decimal" className="h-10 w-24" aria-label={`Poids ${r.stop.bakery.name} ${CATEGORY_LABELS[r.category]}`} />
                      </td>
                      <td>
                        <Select name={`dest_${r.id}`} defaultValue={r.destinationId ?? ""} className="h-10" aria-label={`Destination ${r.stop.bakery.name} ${CATEGORY_LABELS[r.category]}`}>
                          <option value="">— À affecter —</option>
                          {dests.map((d) => (
                            <option key={d.id} value={d.id} disabled={d.acceptedCategories.length > 0 && !d.acceptedCategories.includes(r.category)}>
                              {DESTINATION_TYPE_LABELS[d.type]} — {d.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ActionForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
