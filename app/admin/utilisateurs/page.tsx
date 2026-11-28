import { basketsEnabled } from "@/lib/features";
import { prisma } from "@/lib/db";
import { PageTitle } from "@/components/admin/page-title";
import { ActionForm } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { ROLE_LABELS, TRANSPORT_LABELS } from "@/lib/domain/types";
import { createUser, resetPassword, saveCollector, toggleUser } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Utilisateurs" };

export default async function UsersPage() {
  const [users, bakeries] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], include: { bakery: { select: { name: true } }, collector: true } }),
    prisma.bakery.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle title="Utilisateurs et collecteurs" />
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-stone-300"><th className="py-2">Nom</th><th>Email</th><th>Rôle</th><th>Rattachement / véhicule</th><th>Mot de passe</th><th>État</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-stone-100 align-top">
                  <td className="py-2 font-semibold">{u.name}</td>
                  <td>{u.email}</td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td>
                    {u.bakery?.name}
                    {u.collector && (
                      <ActionForm action={saveCollector} submitLabel="OK" size="sm" className="flex flex-wrap items-end gap-2 [&>button]:mt-0">
                        <input type="hidden" name="id" value={u.collector.id} />
                        <Select name="transportMode" defaultValue={u.collector.transportMode} aria-label="Mode de transport" className="h-9 w-48 text-sm">
                          {Object.entries(TRANSPORT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </Select>
                        <Input name="capacityKg" defaultValue={u.collector.capacityKg} aria-label="Capacité (kg)" className="h-9 w-20 text-sm" inputMode="decimal" />
                        <span className="self-center text-xs">kg</span>
                      </ActionForm>
                    )}
                  </td>
                  <td>
                    <ActionForm action={resetPassword} submitLabel="Changer" size="sm" variant="outline" className="flex items-end gap-2 [&>button]:mt-0">
                      <input type="hidden" name="id" value={u.id} />
                      <Input name="password" type="password" placeholder="Nouveau" aria-label={`Nouveau mot de passe pour ${u.name}`} className="h-9 w-32 text-sm" autoComplete="new-password" />
                    </ActionForm>
                  </td>
                  <td>
                    <ActionForm action={toggleUser} submitLabel={u.active ? "Désactiver" : "Réactiver"} size="sm" variant={u.active ? "outline" : "success"} className="[&>button]:mt-0">
                      <input type="hidden" name="id" value={u.id} />
                      {!u.active && <Badge className="mb-1">Désactivé</Badge>}
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Nouveau compte</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={createUser} submitLabel="Créer le compte">
            <div className="grid gap-3 sm:grid-cols-3">
              <div><Label htmlFor="u-name">Nom</Label><Input id="u-name" name="name" required /></div>
              <div><Label htmlFor="u-email">Email</Label><Input id="u-email" name="email" type="email" required /></div>
              <div><Label htmlFor="u-pass">Mot de passe initial</Label><Input id="u-pass" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
              <div>
                <Label htmlFor="u-role">Rôle</Label>
                <Select id="u-role" name="role" defaultValue="BAKERY">
                  {Object.entries(ROLE_LABELS).filter(([role]) => role !== "PICKER" || basketsEnabled()).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="u-bakery">Boulangerie (rôle Boulangerie)</Label>
                <Select id="u-bakery" name="bakeryId" defaultValue="">
                  <option value="">—</option>
                  {bakeries.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="u-mode">Véhicule (collecteur)</Label>
                  <Select id="u-mode" name="transportMode" defaultValue="VELO_CARGO">
                    {Object.entries(TRANSPORT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </div>
                <div><Label htmlFor="u-cap">Capacité (kg)</Label><Input id="u-cap" name="capacityKg" defaultValue="80" inputMode="decimal" /></div>
              </div>
            </div>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
