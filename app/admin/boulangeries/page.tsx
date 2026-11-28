import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm } from "@/components/admin/action-form";
import { approveBakery } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Boulangeries" };

export default async function BakeriesPage() {
  const bakeries = await prisma.bakery.findMany({ orderBy: [{ pendingApproval: "desc" }, { active: "desc" }, { name: "asc" }], include: { _count: { select: { users: true } } } });
  return (
    <div>
      <PageTitle title="Boulangeries">
        <Link href="/admin/boulangeries/nouvelle" className={buttonVariants()}>Nouvelle boulangerie</Link>
      </PageTitle>
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-stone-300">
                <th className="py-2">Nom</th><th>Adresse</th><th>Contact</th><th>Limite</th><th>Créneau</th><th>Comptes</th><th>État</th>
              </tr>
            </thead>
            <tbody>
              {bakeries.map((b) => (
                <tr key={b.id} className="border-b border-stone-100">
                  <td className="py-2 font-semibold"><Link className="underline" href={`/admin/boulangeries/${b.id}`}>{b.name}</Link></td>
                  <td>{b.address}, {b.postalCode}</td>
                  <td>{b.contactName ?? "—"}</td>
                  <td>{b.declarationCutoff}</td>
                  <td>{b.pickupWindowStart}–{b.pickupWindowEnd}</td>
                  <td>{b._count.users}</td>
                  <td>
                    {b.pendingApproval ? (
                      <ActionForm action={approveBakery} submitLabel="Valider l’inscription" size="sm" variant="success" className="flex items-center gap-2 [&>button]:mt-0">
                        <input type="hidden" name="id" value={b.id} />
                        <Badge variant="warning">À valider</Badge>
                      </ActionForm>
                    ) : b.active ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <Badge>Inactive</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
