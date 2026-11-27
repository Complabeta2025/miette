import { prisma } from "@/lib/db";
import { verifyAuditLog } from "@/lib/audit";
import { PageTitle } from "@/components/admin/page-title";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/domain/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Journal d'audit" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ verifier?: string }> }) {
  const sp = await searchParams;
  const [rows, check] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { id: "desc" }, take: 200 }),
    sp.verifier ? verifyAuditLog() : Promise.resolve(null),
  ]);
  const actors = new Map((await prisma.user.findMany({ select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return (
    <div className="space-y-4">
      <PageTitle title="Journal d'audit (append-only)">
        <a href="/admin/audit?verifier=1" className="rounded-xl bg-stone-900 px-4 py-2 font-semibold text-white">Vérifier l&apos;intégrité</a>
      </PageTitle>
      <p className="text-sm text-stone-700">
        Chaque événement (déclaration, enlèvement, affectation…) est ajouté au journal sans pouvoir être modifié ni supprimé (trigger PostgreSQL),
        et chaîné au précédent par une empreinte SHA-256 : toute altération est détectée par la vérification.
      </p>
      {check && (
        <Alert variant={check.ok ? "success" : "danger"}>
          {check.ok ? `Chaîne intègre : ${check.count} événements vérifiés.` : `Rupture de la chaîne détectée à l'événement n° ${check.brokenAtId} !`}
        </Alert>
      )}
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead>
              <tr className="border-b border-stone-300"><th className="py-2">N°</th><th>Date</th><th>Acteur</th><th>Action</th><th>Objet</th><th>Détails</th><th>Empreinte</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.id)} className="border-b border-stone-100 align-top">
                  <td className="py-1">{String(r.id)}</td>
                  <td className="whitespace-nowrap">{formatDateTime(r.at)}</td>
                  <td>{r.actorId ? actors.get(r.actorId) ?? r.actorId : "Système"}</td>
                  <td className="font-semibold">{r.action}</td>
                  <td>{r.entity}</td>
                  <td className="max-w-md break-all font-mono">{JSON.stringify(r.payload)}</td>
                  <td className="font-mono">{r.hash.slice(0, 12)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
