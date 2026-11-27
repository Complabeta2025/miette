import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

/** Stockage des photos sur disque local (interface simple, remplaçable par S3/R2) */
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function root() {
  return path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
}

export class UploadError extends Error {}

/** Enregistre une photo et renvoie son URL interne (/api/fichiers/...) */
export async function savePhoto(file: File | null | undefined): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = ALLOWED[file.type];
  if (!ext) throw new UploadError("Format de photo non accepté (JPEG, PNG ou WebP).");
  if (file.size > MAX_BYTES) throw new UploadError("Photo trop lourde (5 Mo maximum).");
  const now = new Date();
  const rel = path.posix.join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, "0"), `${randomUUID()}.${ext}`);
  const abs = path.join(root(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, Buffer.from(await file.arrayBuffer()));
  return `/api/fichiers/${rel}`;
}

/** Lit un fichier stocké ; refuse toute tentative de sortie du dossier */
export async function readStored(rel: string): Promise<{ data: Buffer; type: string } | null> {
  const abs = path.resolve(root(), rel);
  if (!abs.startsWith(root() + path.sep)) return null;
  const ext = path.extname(abs).slice(1);
  const type = Object.entries(ALLOWED).find(([, e]) => e === ext)?.[0];
  if (!type) return null;
  try {
    return { data: await readFile(abs), type };
  } catch {
    return null;
  }
}
