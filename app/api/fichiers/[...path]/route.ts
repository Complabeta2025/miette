import { auth } from "@/auth";
import { readStored } from "@/lib/storage";

/** Sert les photos aux utilisateurs connectés uniquement */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const session = await auth();
  if (!session?.user) return new Response("Non autorisé", { status: 401 });
  const { path } = await params;
  const f = await readStored(path.join("/"));
  if (!f) return new Response("Introuvable", { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": f.type, "Cache-Control": "private, max-age=86400" },
  });
}
