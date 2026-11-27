import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";

test("export CSV et PDF mensuel", async ({ page }) => {
  await login(page, "admin@miette.test");
  await page.goto("/admin/collectes");
  await expect(page.getByRole("heading", { name: "Collectes et traçabilité" })).toBeVisible();

  const csv = await page.request.get("/api/admin/export");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const text = await csv.text();
  expect(text.split("\r\n")[0]).toContain("Date;Boulangerie;Adresse;Collecteur");
  expect(text.split("\r\n").length).toBeGreaterThan(10);

  const bakery = await db.bakery.findFirstOrThrow({ where: { name: "Maison Pétrin" } });
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date()).slice(0, 7);
  const pdf = await page.request.get(`/api/admin/rapports/${bakery.id}?mois=${month}`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("les exports sont réservés à l'admin", async ({ page }) => {
  await login(page, "roquette@miette.test");
  const r = await page.request.get("/api/admin/export", { maxRedirects: 0 });
  expect([302, 307, 401]).toContain(r.status());
});

test("le journal d'audit refuse les modifications", async () => {
  await expect(db.$executeRawUnsafe(`UPDATE "AuditLog" SET action = 'X' WHERE id = 1`)).rejects.toThrow(/append-only/);
  await expect(db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE id = 1`)).rejects.toThrow(/append-only/);
});
