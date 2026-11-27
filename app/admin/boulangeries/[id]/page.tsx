import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BakeryForm } from "../bakery-form";
import { toggleBakery } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditBakery({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await prisma.bakery.findUnique({ where: { id }, include: { users: { select: { email: true, name: true, active: true } } } });
  if (!b) notFound();
  return (
    <div className="space-y-6">
      <PageTitle title={b.name}>
        <ActionForm action={toggleBakery} submitLabel={b.active ? "Désactiver" : "Réactiver"} variant={b.active ? "danger" : "success"} size="sm">
          <input type="hidden" name="id" value={b.id} />
        </ActionForm>
      </PageTitle>
      <Card>
        <CardContent className="pt-4">
          <BakeryForm values={b} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Comptes rattachés</CardTitle></CardHeader>
        <CardContent>
          {b.users.length === 0 ? (
            <p className="text-sm">Aucun compte. Créez-en un dans « Utilisateurs ».</p>
          ) : (
            <ul className="text-sm">{b.users.map((u) => <li key={u.email}>{u.name} — {u.email}{!u.active && " (désactivé)"}</li>)}</ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
