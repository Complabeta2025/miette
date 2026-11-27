import { AppShell } from "@/components/app-shell";
import { requireCollector } from "@/lib/session";
import { SyncStatus } from "@/components/collector/sync-status";

export default async function CollectorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCollector();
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
      <SyncStatus />
      {children}
    </AppShell>
  );
}
