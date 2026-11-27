import { AppShell } from "@/components/app-shell";
import { requireCollector } from "@/lib/session";

export default async function CollectorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCollector();
  return (
    <AppShell
      title="Tournée du jour"
      subtitle={user.name ?? undefined}
      nav={[
        { href: "/collecteur", label: "Arrêts" },
        { href: "/collecteur/carte", label: "Carte" },
      ]}
    >
      {children}
    </AppShell>
  );
}
