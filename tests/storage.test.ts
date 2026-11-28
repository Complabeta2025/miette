import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { sanitizeImage, sniffImage, UploadError } from "@/lib/storage";

async function jpegWithGps() {
  return sharp({ create: { width: 64, height: 48, channels: 3, background: "#c8883a" } })
    .withExif({ IFD0: { Copyright: "secret-photographe" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "48/1 51/1 24/1" } })
    .jpeg()
    .toBuffer();
}

describe("photos : validation et nettoyage côté serveur", () => {
  it("reconnaît le vrai format d'après les octets, pas d'après le nom ou le type annoncé", async () => {
    expect(sniffImage(await jpegWithGps())).toBe("jpeg");
    expect(sniffImage(await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer())).toBe("png");
    expect(sniffImage(await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).webp().toBuffer())).toBe("webp");
    expect(sniffImage(Buffer.from("<?php echo 1; ?>".padEnd(40, " ")))).toBeNull();
    expect(sniffImage(Buffer.from("<svg onload=alert(1)></svg>".padEnd(40, " ")))).toBeNull();
  });

  it("supprime l'EXIF et la position GPS, ré-encode en JPEG", async () => {
    const before = await sharp(await jpegWithGps()).metadata();
    expect(before.exif).toBeDefined(); // la source contient bien des métadonnées
    const clean = await sanitizeImage(await jpegWithGps());
    const after = await sharp(clean).metadata();
    expect(after.format).toBe("jpeg");
    expect(after.exif).toBeUndefined();
    expect(clean.includes(Buffer.from("secret-photographe"))).toBe(false);
  });

  it("refuse un faux fichier image, une image tronquée et une photo trop lourde", async () => {
    await expect(sanitizeImage(Buffer.from("MZ\u0090 exécutable déguisé".padEnd(100, "x")))).rejects.toThrow(UploadError);
    const good = await jpegWithGps();
    await expect(sanitizeImage(good.subarray(0, 40))).rejects.toThrow(UploadError);
    await expect(sanitizeImage(Buffer.alloc(5 * 1024 * 1024 + 1, 0xff))).rejects.toThrow(/trop lourde/);
  });

  it("limite les dimensions (1600 px) pour un affichage léger", async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    const out = await sharp(await sanitizeImage(big)).metadata();
    expect(Math.max(out.width!, out.height!)).toBe(1600);
  });
});
