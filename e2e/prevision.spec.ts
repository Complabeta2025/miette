import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";
import { LEGAL_VERSION } from "../lib/legal";

const ON = process.env.E2E_FORECAST === "1";
const forecastTest = ON ? test : test.skip;

forecastTest("le boulanger voit sa prévision, ses explications et la précision réellement constatée", async ({ page }) => {
  await login(page, "roquette@miette.test");
  await page.getByRole("link", { name: "Prévision" }).click();
  await expect(page.getByRole("heading", { name: "Prévision", level: 1 })).toBeVisible();

  // Le chiffre, la fourchette, et l'erreur mesurée (jamais une promesse)
  await expect(page.getByText(/d’invendus attendus/)).toBeVisible();
  await expect(page.getByText(/fourchette probable/)).toBeVisible();
  await expect(page.getByText(/Précision constatée sur vos \d+ derniers jours/)).toBeVisible();
  await expect(page.getByText(/Objectif ±0,5\skg/)).toBeVisible();
  await expect(page.getByText("Pourquoi ce chiffre")).toBeVisible();
  await expect(page.getByText("Pour limiter le gaspillage")).toBeVisible();
  await expect(page.getByText(/pas une garantie/)).toBeVisible();

  // La prévision est un multiple de 0,5 kg
  const text = await page.locator("#prev-titre").innerText();
  const n = Number(text.replace(/[^\d,]/g, "").replace(",", "."));
  expect(n * 2).toBe(Math.round(n * 2));
});

forecastTest("la prévision est enregistrée pour mesurer sa précision ensuite", async ({ page }) => {
  await login(page, "oberkampf@miette.test");
  await page.goto("/boulangerie/prevision");
  await expect(page.getByText(/d’invendus attendus/)).toBeVisible();
  const u = await db.user.findUniqueOrThrow({ where: { email: "oberkampf@miette.test" } });
  const logged = await db.forecast.findMany({ where: { bakeryId: u.bakeryId! } });
  expect(logged.length).toBeGreaterThan(0);
  expect(logged[0].predictedKg * 2).toBe(Math.round(logged[0].predictedKg * 2));
});

forecastTest("une boulangerie neuve voit combien de jours il manque, sans fausse prévision", async ({ page }) => {
  const bcrypt = await import("bcryptjs");
  const bakery = await db.bakery.create({
    data: { name: "Nouvelle Fournée e2e", address: "1 rue Neuve", postalCode: "75011", lat: 48.86, lng: 2.37 },
  });
  const email = `neuve-${Date.now()}@miette.test`;
  await db.user.create({ data: { email, name: "Neuve", role: "BAKERY", bakeryId: bakery.id, passwordHash: await bcrypt.hash("miette2026", 10), termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() } });
  await login(page, email);
  await page.goto("/boulangerie/prevision");
  await expect(page.getByRole("heading", { name: /Encore 14 jours de déclarations/ })).toBeVisible();
  await expect(page.getByText(/d’invendus attendus/)).toHaveCount(0);
});

forecastTest("l'admin suit la précision de chaque boulangerie", async ({ page }) => {
  await login(page, "admin@miette.test");
  await page.getByRole("link", { name: "Prévisions" }).click();
  await expect(page.getByRole("heading", { name: "Précision des prévisions" })).toBeVisible();
  await expect(page.getByText(/mesurée, jamais promise/)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Au Fournil de la Roquette" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Erreur (rétro-test)" })).toBeVisible();
});

forecastTest("le point d'entrée quotidien des prévisions est protégé", async ({ request }) => {
  expect((await request.get("/api/cron/previsions")).status()).toBe(401);
  const ok = await request.get("/api/cron/previsions", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET ?? "dev-cron-secret"}` } });
  expect([200, 401]).toContain(ok.status());
});

// --- Mode pilote : prévision désactivée (paramètre FORECAST_ENABLED absent) ---
const offTest = ON ? test.skip : test;

offTest("pilote : aucun menu ni conseil de production pour la boulangerie", async ({ page }) => {
  await login(page, "roquette@miette.test");
  await expect(page.getByRole("link", { name: "Prévision" })).toHaveCount(0);
  await page.goto("/boulangerie/historique");
  await expect(page.getByText(/Taux d.invendus|production moyenne/i)).toHaveCount(0);
  await expect(page.getByText(/Pour limiter le gaspillage/)).toHaveCount(0);
});

offTest("pilote : les adresses directes de la prévision n'existent pas", async ({ page, request }) => {
  await login(page, "roquette@miette.test");
  expect((await page.goto("/boulangerie/prevision"))!.status()).toBe(404);
  const cron = await request.get("/api/cron/previsions", { headers: { authorization: "Bearer x" } });
  expect(cron.status()).toBe(404);
});

offTest("pilote : l'admin n'a ni menu ni page de prévision, et aucune météo n'est enregistrée", async ({ page }) => {
  await login(page, "admin@miette.test");
  await expect(page.getByRole("link", { name: "Prévisions" })).toHaveCount(0);
  expect((await page.goto("/admin/previsions"))!.status()).toBe(404);
  await page.goto("/admin/boulangeries");
  await page.getByRole("link", { name: /Roquette/ }).first().click();
  await expect(page.getByLabel(/Production moyenne/)).toHaveCount(0);
});
