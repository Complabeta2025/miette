import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/session";
import { basketsEnabled, forecastEnabled } from "@/lib/features";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("ADMIN");
  return (
    <AppShell
      wide
      title="Administration"
      nav={[
        ...(basketsEnabled() ? [{ href: "/admin/paniers", label: "Paniers" }] : [
          { href: "/admin", label: "Tableau de bord" },
          { href: "/admin/tournees", label: "Tournées" },
          { href: "/admin/affectation", label: "Affectation" },
          { href: "/admin/collectes", label: "Collectes" },
          { href: "/admin/secours", label: "Plan de secours" },
        ]),
        ...(forecastEnabled() ? [{ href: "/admin/previsions", label: "Prévisions" }] : []),
        { href: "/admin/rapports", label: "Rapports PDF" },
        { href: "/admin/boulangeries", label: "Boulangeries" },
        { href: "/admin/utilisateurs", label: "Utilisateurs" },
        { href: "/admin/destinations", label: "Destinations" },
        { href: "/admin/signalements", label: "Signalements" },
        { href: "/admin/emails", label: "E-mails" },
        { href: "/admin/audit", label: "Journal" },
        { href: "/admin/parametres", label: "Paramètres" },
      ]}
    >
      {children}
    </AppShell>
  );
}
