import { expect, test, type Page } from "@playwright/test";
import { db, login, openDeclarations } from "./helpers";

const EMAIL = "aligre@miette.test";

test.beforeAll(async () => {
  await openDeclarations(EMAIL);
});

// Chaque test repart d'une boulangerie qui n'a pas encore déclaré aujourd'hui
test.beforeEach(async () => {
  const u = await db.user.findUniqueOrThrow({ where: { email: EMAIL } });
  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date()) + "T00:00:00Z");
  await db.pickupDeclaration.deleteMany({ where: { bakeryId: u.bakeryId!, date: today } });
});

async function openCamera(page: Page) {
  await login(page, EMAIL);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Plus de Pain" }).click();
  await page.getByRole("button", { name: /Prendre une photo/ }).click();
  await expect(page.getByRole("dialog", { name: "Prendre une photo" })).toBeVisible();
}

test("la caméra ne s'ouvre qu'après le clic « Autoriser », puis prise, aperçu et envoi", async ({ page }) => {
  let asked = 0;
  await page.addInitScript(() => {
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (c) => {
      (window as unknown as { __asked: number }).__asked = ((window as unknown as { __asked?: number }).__asked ?? 0) + 1;
      return orig(c);
    };
  });
  await openCamera(page);

  // Étape d'explication : aucune demande d'accès tant que l'utilisateur n'a pas cliqué
  await expect(page.getByText("Autoriser l’accès à la caméra")).toBeVisible();
  asked = await page.evaluate(() => (window as unknown as { __asked?: number }).__asked ?? 0);
  expect(asked).toBe(0);

  await page.getByRole("button", { name: "Autoriser la caméra" }).click();
  await expect(page.getByLabel("Aperçu de la caméra")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { __asked?: number }).__asked)).toBe(1);

  await page.getByRole("button", { name: "Prendre la photo" }).click();
  await expect(page.getByAltText("Photo prise")).toBeVisible();

  // La caméra est éteinte dès la photo prise (plus aucune piste active)
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("video").length)).toBe(0);

  await page.getByRole("button", { name: "Utiliser cette photo" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByAltText("Photo jointe")).toBeVisible();

  await page.getByRole("button", { name: /Envoyer ma déclaration/ }).click();
  await expect(page.getByText("Déclaration du jour envoyée")).toBeVisible();

  // La photo est bien enregistrée côté serveur, en JPEG, sans métadonnées
  const u = await db.user.findUniqueOrThrow({ where: { email: EMAIL } });
  const decl = await db.pickupDeclaration.findFirstOrThrow({ where: { bakeryId: u.bakeryId!, category: "PAIN" }, orderBy: { createdAt: "desc" } });
  expect(decl.photoUrl).toMatch(/^\/api\/fichiers\/.+\.jpg$/);
  const img = await page.request.get(decl.photoUrl!);
  expect(img.status()).toBe(200);
  expect(img.headers()["content-type"]).toBe("image/jpeg");
  const bytes = await img.body();
  expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff");
  expect(bytes.includes(Buffer.from("Exif"))).toBe(false);
});

test("la caméra est coupée à la fermeture de la fenêtre", async ({ page }) => {
  await page.addInitScript(() => {
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks = [];
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await orig(c);
      (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.push(...s.getTracks());
      return s;
    };
  });
  await openCamera(page);
  await page.getByRole("button", { name: "Autoriser la caméra" }).click();
  await expect(page.getByLabel("Aperçu de la caméra")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.every((t) => t.readyState === "live"))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.every((t) => t.readyState === "ended"))).toBe(true);
});

test("accès refusé : explications et repli galerie, sans plantage", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
  });
  await openCamera(page);
  await page.getByRole("button", { name: "Autoriser la caméra" }).click();
  await expect(page.getByRole("alert").getByText("L’accès à la caméra est bloqué")).toBeVisible();
  await expect(page.getByText(/Autorisations/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Choisir dans la galerie" })).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("aucune caméra sur l'appareil : message clair", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error("none"), { name: "NotFoundError" }));
  });
  await openCamera(page);
  await page.getByRole("button", { name: "Autoriser la caméra" }).click();
  await expect(page.getByText("Aucune caméra trouvée")).toBeVisible();
});

test("choix d'une image directement dans la galerie, sans ouvrir la caméra", async ({ page }) => {
  await login(page, EMAIL);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Plus de Pain" }).click();
  await expect(page.getByRole("button", { name: "Galerie", exact: true })).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Choisir une photo depuis la galerie").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Photo jointe")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("repli galerie depuis la fenêtre caméra", async ({ page }) => {
  await openCamera(page);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("dialog").getByLabel("Choisir une photo dans la galerie").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Photo jointe")).toBeVisible();
});

test("en-têtes de sécurité : caméra réservée à l'appli, micro et position interdits", async ({ request }) => {
  const res = await request.get("/connexion");
  const h = res.headers();
  expect(h["permissions-policy"]).toContain("camera=(self)");
  expect(h["permissions-policy"]).toContain("microphone=()");
  expect(h["permissions-policy"]).toContain("geolocation=()");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("aucun débordement horizontal sur mobile (la fenêtre ne s'élargit pas)", async ({ page }) => {
  const width = () => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  await page.goto("/connexion");
  await page.waitForLoadState("networkidle");
  let w = await width();
  expect(w.scroll).toBeLessThanOrEqual(w.inner);
  await login(page, EMAIL);
  await page.waitForLoadState("networkidle");
  w = await width();
  expect(w.scroll).toBeLessThanOrEqual(w.inner);
});
