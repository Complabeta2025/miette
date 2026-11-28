import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ISSUE_TYPE_LABELS } from "@/lib/domain/types";
import { dateToDay, formatDateTime, formatDayLong } from "@/lib/domain/time";
import { applyCorrectionAction, resolveIssue } from "../actions";
import { CATEGORY_LABELS, UNIT_LABELS } from "@/lib/domain/types";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";
export const metadata = { title: "Signalements" };

export default async function IssuesPage() {
  const issues = await prisma.issue.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, include: { bakery: { select: { name: true } } } });
  const corrections = issues.filter((i) => i.type === "CORRECTION_DECLARATION" && i.status === "OUVERT");
  const declsFor = new Map(
    await Promise.all(
      corrections.map(async (i) => [i.id, await prisma.pickupDeclaration.findMany({ where: { bakeryId: i.bakeryId, date: i.date, nothingToDeclare: false }, orderBy: { category: "asc" } })] as const),
    ),
  );
  return (
    <div>
      <PageTitle title="Signalements" />
      <div className="space-y-3">
        {issues.length === 0 && <p>Aucun signalement.</p>}
        {issues.map((i) => (
          <Card key={i.id}>
            <CardContent className="flex flex-wrap items-start justify-between gap-3 pt-4">
              <div>
                <p className="font-bold">{i.bakery.name} — {ISSUE_TYPE_LABELS[i.type]}</p>
                <p className="text-sm first-letter:uppercase text-stone-600">{formatDayLong(dateToDay(i.date))} · envoyé le {formatDateTime(i.createdAt)}</p>
                <p className="mt-1">{i.message}</p>
                {declsFor.get(i.id) && declsFor.get(i.id)!.length > 0 && (
                  <ActionForm action={applyCorrectionAction} submitLabel="Appliquer la correction" size="sm" className="mt-3 space-y-2">
                    <input type="hidden" name="id" value={i.id} />
                    {declsFor.get(i.id)!.map((d) => (
                      <label key={d.id} className="flex items-center gap-2 text-sm">
                        <span className="w-32">{CATEGORY_LABELS[d.category!]}</span>
                        <Input name={`qty-${d.category}`} defaultValue={String(d.estimatedQty).replace(".", ",")} inputMode="decimal" className="h-9 w-24" aria-label={`Nouvelle quantité ${CATEGORY_LABELS[d.category!]}`} />
                        <span>{UNIT_LABELS[d.unit]}</span>
                      </label>
                    ))}
                  </ActionForm>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={i.status === "OUVERT" ? "warning" : "success"}>{i.status === "OUVERT" ? "Ouvert" : "Résolu"}</Badge>
                <ActionForm action={resolveIssue} submitLabel={i.status === "OUVERT" ? "Marquer résolu" : "Rouvrir"} size="sm" variant="outline" className="[&>button]:mt-0">
                  <input type="hidden" name="id" value={i.id} />
                </ActionForm>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
