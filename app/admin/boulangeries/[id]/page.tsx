import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BakeryForm } from "../bakery-form";
import { approveBakery, toggleBakery } from "../../actions";
import { Alert } from "@/components/ui/alert";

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
      {b.pendingApproval && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>Inscription en ligne à valider. Vérifiez l’adresse, la position (géolocalisez si besoin), l’heure limite et le créneau, enregistrez, puis validez.</span>
          <ActionForm action={approveBakery} submitLabel="Valider l’inscription" size="sm" variant="success" className="[&>button]:mt-0">
            <input type="hidden" name="id" value={b.id} />
          </ActionForm>
        </Alert>
      )}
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
