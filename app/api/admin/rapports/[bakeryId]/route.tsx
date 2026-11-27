import { renderToBuffer } from "@react-pdf/renderer";
import { currentUserWithRole } from "@/lib/session";
import { monthlyReport } from "@/lib/services/reports";
import { MonthlyReportPdf } from "@/lib/pdf/monthly-report";
import { audit } from "@/lib/audit";
import { parisDay } from "@/lib/domain/time";

export const runtime = "nodejs";

/** GET /api/admin/rapports/<bakeryId>?mois=YYYY-MM → PDF */
export async function GET(req: Request, { params }: { params: Promise<{ bakeryId: string }> }) {
  const user = await currentUserWithRole("ADMIN");
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { bakeryId } = await params;
  const mois = new URL(req.url).searchParams.get("mois") ?? parisDay().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) return new Response("Mois invalide", { status: 400 });
  let report;
  try {
    report = await monthlyReport(bakeryId, mois);
  } catch {
    return new Response("Boulangerie introuvable", { status: 404 });
  }
  const pdf = await renderToBuffer(<MonthlyReportPdf r={report} generatedAt={new Date()} />);
  await audit({ actorId: user.id, action: "RAPPORT_PDF", entity: "Bakery", entityId: bakeryId, payload: { mois } });
  const slug = report.bakery.name.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase();
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="miette_${slug}_${mois}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
