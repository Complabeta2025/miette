import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import sharp from "sharp";

/** Stockage des photos sur disque local (interface simple, remplaçable par S3/R2) */
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }; // lecture : les anciens fichiers PNG/WebP restent servis

function root() {
  return path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
}

export class UploadError extends Error {}

/** Reconnaît le vrai format d'après les premiers octets (le type annoncé par le navigateur n'est jamais cru) */
export function sniffImage(buf: Buffer): "jpeg" | "png" | "webp" | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length > 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

/**
 * Valide la photo côté serveur (taille, vrai format, décodage réel), puis la ré-encode en JPEG :
 * toutes les métadonnées (EXIF, position GPS, miniature…) sont supprimées et l'orientation est appliquée.
 * Renvoie l'image nettoyée, ou lève UploadError.
 */
export async function sanitizeImage(input: Buffer): Promise<Buffer> {
  if (input.length > MAX_BYTES) throw new UploadError("Photo trop lourde (5 Mo maximum).");
  if (!sniffImage(input)) throw new UploadError("Format de photo non accepté (JPEG, PNG ou WebP).");
  try {
    return await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer(); // sharp n'écrit aucune métadonnée par défaut
  } catch {
    throw new UploadError("Photo illisible : choisissez une autre image.");
  }
}

/** Enregistre une photo nettoyée et renvoie son URL interne (/api/fichiers/...) */
export async function savePhoto(file: File | null | undefined): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_BYTES) throw new UploadError("Photo trop lourde (5 Mo maximum).");
  const clean = await sanitizeImage(Buffer.from(await file.arrayBuffer()));
  const now = new Date();
  const rel = path.posix.join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, "0"), `${randomUUID()}.jpg`);
  const abs = path.join(root(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, clean, { mode: 0o600 });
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
