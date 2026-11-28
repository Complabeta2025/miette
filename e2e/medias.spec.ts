import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { db, login } from "./helpers";

/** Les photos sont privées : chaque lecture est contrôlée par rôle et par boutique. */
const parisToday = () => new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date())}T00:00:00Z`);

test("photos : lecture réservée à la boutique propriétaire, au collecteur de la tournée et à l'admin", async ({ page, browser, request }) => {
  const date = parisToday();
  const stop = await db.pickupStop.findFirstOrThrow({ where: { route: { date } }, include: { bakery: { include: { users: true } } } });
  const ownerEmail = stop.bakery.users[0].email;
  const other = await db.bakery.findFirstOrThrow({ where: { id: { not: stop.bakeryId }, active: true }, include: { users: true } });

  // Un vrai fichier JPEG dans le stockage privé, rattaché à une déclaration de la boutique du premier arrêt
  const rel = `2026/11/e2e-${Date.now()}.jpg`;
  const abs = path.resolve(process.env.UPLOAD_DIR ?? "./uploads", rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, await sharp({ create: { width: 40, height: 30, channels: 3, background: "#d9a45b" } }).jpeg().toBuffer());
  await db.pickupDeclaration.deleteMany({ where: { bakeryId: stop.bakeryId, date } });
  await db.pickupDeclaration.create({ data: { bakeryId: stop.bakeryId, date, category: "PAIN", estimatedQty: 4, estimatedKg: 4, photoUrl: `/api/fichiers/${rel}` } });
  const url = `/api/fichiers/${rel}`;

  // Sans connexion : refusé
  expect((await request.get(url)).status()).toBe(401);

  const as = async (email: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await login(p, email);
    const status = (await p.request.get(url)).status();
    const headers = (await p.request.get(url)).headers();
    await ctx.close();
    return { status, headers };
  };

  const owner = await as(ownerEmail);
  expect(owner.status).toBe(200);
  expect(owner.headers["content-type"]).toBe("image/jpeg");
  expect(owner.headers["cache-control"]).toMatch(/no-store/);
  expect(owner.headers["x-content-type-options"]).toBe("nosniff");
  expect((await as(other.users[0].email)).status).toBe(404); // une autre boutique ne la voit pas
  expect((await as("admin@miette.test")).status).toBe(200);
  expect((await as("collecteur@miette.test")).status).toBe(200); // la boutique est sur sa tournée du jour

  // Le même collecteur ne voit pas la photo d'une boutique qui n'est pas dans sa tournée
  const rel2 = `2026/11/e2e-hors-tournee-${Date.now()}.jpg`;
  const abs2 = path.resolve(process.env.UPLOAD_DIR ?? "./uploads", rel2);
  writeFileSync(abs2, await sharp({ create: { width: 40, height: 30, channels: 3, background: "#aa5522" } }).jpeg().toBuffer());
  await db.pickupDeclaration.create({ data: { bakeryId: other.id, date: new Date("2026-01-05T00:00:00Z"), category: "PAIN", estimatedQty: 1, estimatedKg: 1, photoUrl: `/api/fichiers/${rel2}` } });
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await login(p, "collecteur@miette.test");
  const inRoute = await db.pickupStop.count({ where: { bakeryId: other.id, route: { collector: { user: { email: "collecteur@miette.test" } }, date: new Date("2026-01-05T00:00:00Z") } } });
  const st = (await p.request.get(`/api/fichiers/${rel2}`)).status();
  expect(inRoute).toBe(0);
  expect(st).toBe(404);
  await ctx.close();

  // Un chemin hors du dossier ou un fichier inconnu ne sort jamais
  await login(page, "admin@miette.test");
  expect((await page.request.get("/api/fichiers/..%2F..%2Fpackage.json")).status()).toBe(404);
  expect((await page.request.get("/api/fichiers/2026/11/inconnu.jpg")).status()).toBe(404);
});

test("isolation des boutiques : une boulangerie ne lit ni l'historique ni les exports d'une autre", async ({ page, request }) => {
  await login(page, "petrin@miette.test");
  // Exports et rapports : réservés à l'administration
  for (const u of ["/api/admin/export?type=collectes", "/api/admin/rapports?mois=2026-10"]) {
    const r = await page.request.get(u, { maxRedirects: 0 });
    expect([302, 303, 307, 401, 403, 404]).toContain(r.status());
  }
  // Zones des autres rôles : redirection vers son propre espace
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/boulangerie/);
  await page.goto("/collecteur");
  await expect(page).toHaveURL(/\/boulangerie/);
  void request;
});
