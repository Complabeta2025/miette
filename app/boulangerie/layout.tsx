import { AppShell } from "@/components/app-shell";
import { requireBakery } from "@/lib/session";
import { prisma } from "@/lib/db";
import { forecastEnabled } from "@/lib/features";

export default async function BakeryLayout({ children }: { children: React.ReactNode }) {
  const user = await requireBakery();
  const bakery = await prisma.bakery.findUnique({ where: { id: user.bakeryId }, select: { name: true } });
  return (
    <AppShell
      title={bakery?.name ?? "Ma boulangerie"}
      subtitle={user.name ?? undefined}
      nav={[
        { href: "/boulangerie", label: "Ce soir" },
        ...(forecastEnabled() ? [{ href: "/boulangerie/prevision", label: "Prévision" }] : []),
        { href: "/boulangerie/historique", label: "Historique" },
        { href: "/boulangerie/fermetures", label: "Fermetures" },
        { href: "/boulangerie/signaler", label: "Signaler un problème" },
      ]}
    >
      {children}
    </AppShell>
  );
}
