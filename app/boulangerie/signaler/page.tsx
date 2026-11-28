import { prisma } from "@/lib/db";
import { requireBakery } from "@/lib/session";
import { dateToDay, formatDayLong } from "@/lib/domain/time";
import { ISSUE_TYPE_LABELS } from "@/lib/domain/types";
import { Badge } from "@/components/ui/badge";
import { IssueForm } from "./issue-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Signaler un problème" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const sp = await searchParams;
  const user = await requireBakery();
  const issues = await prisma.issue.findMany({ where: { bakeryId: user.bakeryId }, orderBy: { createdAt: "desc" }, take: 5 });
  return (
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-16 lg:space-y-0">
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Signaler un problème</h1>
        <IssueForm defaultType={sp.type === "correction" ? "CORRECTION_DECLARATION" : "COLLECTEUR_ABSENT"} />
      </div>
      {issues.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-bold">Mes derniers signalements</h2>
          <ul className="space-y-2">
            {issues.map((i) => (
              <li key={i.id} className="rounded-xl border border-stone-200 bg-white p-3 text-sm">
                <div className="flex justify-between gap-2">
                  <strong>{ISSUE_TYPE_LABELS[i.type]}</strong>
                  <Badge variant={i.status === "RESOLU" ? "success" : "warning"}>{i.status === "RESOLU" ? "Résolu" : "En cours"}</Badge>
                </div>
                <p className="first-letter:uppercase text-stone-600">{formatDayLong(dateToDay(i.date))}</p>
                <p className="mt-1">{i.message}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
