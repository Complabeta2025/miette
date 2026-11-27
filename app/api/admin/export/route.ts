import { currentUserWithRole } from "@/lib/session";
import { audit } from "@/lib/audit";
import { collectionRows, CSV_HEADER, toCsvRow } from "@/lib/services/exports";
import { toCsv } from "@/lib/domain/csv";
import { addDays, parisDay } from "@/lib/domain/time";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/admin/export?du=YYYY-MM-DD&au=YYYY-MM-DD&boulangerie=<id> → CSV des collectes */
export async function GET(req: Request) {
  const user = await currentUserWithRole("ADMIN");
  if (!user) return new Response("Non autorisé", { status: 401 });
  const url = new URL(req.url);
  const to = DAY.test(url.searchParams.get("au") ?? "") ? url.searchParams.get("au")! : parisDay();
  const from = DAY.test(url.searchParams.get("du") ?? "") ? url.searchParams.get("du")! : addDays(to, -30);
  const bakeryId = url.searchParams.get("boulangerie") || null;
  const rows = await collectionRows({ from, to, bakeryId });
  await audit({ actorId: user.id, action: "EXPORT_CSV", entity: "Collection", entityId: "*", payload: { from, to, bakeryId, rows: rows.length } });
  return new Response(toCsv(CSV_HEADER, rows.map(toCsvRow)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="collectes_${from}_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
