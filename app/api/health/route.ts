import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Sonde d'état pour la supervision : application + base de données. Aucune donnée sensible. */
export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", db: "ok", version: process.env.APP_VERSION ?? "dev", ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "degraded", db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
