import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/domain/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "E-mails" };

const LABEL = { PENDING: "En attente", SENT: "Envoyé", FAILED: "Échec définitif", BOUNCED: "Rebond", SUPPRESSED: "Adresse supprimée" } as const;
const VARIANT = { PENDING: "warning", SENT: "success", FAILED: "danger", BOUNCED: "danger", SUPPRESSED: "default" } as const;

export default async function EmailsPage() {
  const [rows, problems] = await Promise.all([
    prisma.emailOutbox.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.emailOutbox.count({ where: { status: { in: ["FAILED", "BOUNCED"] } } }),
  ]);
  return (
    <div className="space-y-4">
      <PageTitle title="E-mails transactionnels" />
      <p className="text-sm text-stone-700">
        {problems > 0 ? <strong className="text-red-800">{problems} e-mail(s) en échec ou rebond : contactez le destinataire par un autre moyen.</strong> : "Aucun échec ni rebond."}{" "}
        Les envois sont dédupliqués par événement et repris automatiquement quelques fois ; les actions métier ne dépendent jamais de l’envoi.
      </p>
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Derniers e-mails</caption>
            <thead><tr className="border-b"><th className="py-1">Date</th><th>Type</th><th>Destinataire</th><th>État</th><th>Tentatives</th><th>Détail</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-stone-100 align-top">
                  <td className="py-1 pr-2 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                  <td className="pr-2">{r.kind}</td>
                  <td className="pr-2">{r.to}</td>
                  <td className="pr-2"><Badge variant={VARIANT[r.status]}>{LABEL[r.status]}</Badge></td>
                  <td className="pr-2">{r.attempts}</td>
                  <td>{r.lastError ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
