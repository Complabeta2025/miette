import { redirect } from "next/navigation";
import { basketsEnabled } from "@/lib/features";
import { AppShell } from "@/components/app-shell";
import { requireCollector } from "@/lib/session";
import { SyncStatus } from "@/components/collector/sync-status";
import { SyncOwner } from "@/components/collector/sync-owner";

export default async function CollectorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCollector();
  if (basketsEnabled()) redirect("/paniers");
  return (
    <AppShell
      plainLinks
      title="Tournée du jour"
      subtitle={user.name ?? undefined}
      nav={[
        { href: "/collecteur", label: "Arrêts" },
        { href: "/collecteur/carte", label: "Carte" },
      ]}
    >
      <SyncOwner userId={user.id} />
      <SyncStatus />
      {children}
    </AppShell>
  );
}
