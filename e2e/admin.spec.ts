import { expect, test } from "@playwright/test";
import { login } from "./helpers";

function yesterdayParis() {
  const d = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date()) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

test("parcours admin : tableau de bord, CRUD, tournée, affectation, journal", async ({ page }) => {
  await login(page, "admin@miette.test");

  // Tableau de bord
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByText("CO₂ évité (estim.)")).toBeVisible();
  await expect(page.getByText("Kg collectés par jour et par catégorie")).toBeVisible();

  // Création d'une boulangerie
  await page.goto("/admin/boulangeries/nouvelle");
  await page.getByLabel("Nom").fill("Boulangerie Test e2e");
  await page.getByLabel("Adresse").fill("1 rue de Charonne");
  await page.getByLabel("Code postal").fill("75011");
  await page.getByLabel("Latitude").fill("48.8534");
  await page.getByLabel("Longitude").fill("2.3755");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Boulangerie Test e2e" })).toBeVisible();

  // Compte boulangerie rattaché
  await page.goto("/admin/utilisateurs");
  await page.getByLabel("Nom", { exact: true }).fill("Testeur");
  await page.getByLabel("Email").fill("test-e2e@miette.test");
  await page.getByLabel("Mot de passe initial").fill("motdepasse123");
  await page.getByLabel("Boulangerie (rôle Boulangerie)").selectOption({ label: "Boulangerie Test e2e" });
  await page.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByText("Compte créé pour test-e2e@miette.test.")).toBeVisible();

  // Tournée du jour : affichage et recalcul
  await page.goto("/admin/tournees");
  await expect(page.getByText("Déclarations du jour")).toBeVisible();
  const recalc = page.getByRole("button", { name: /(Recalculer|Générer) la tournée/ });
  if (await recalc.isVisible()) {
    await recalc.click();
    await expect(page.getByText(/tournée\(s\) calculée\(s\)|Aucune déclaration/)).toBeVisible();
  }

  // Affectation de la veille
  await page.goto(`/admin/affectation?jour=${yesterdayParis()}`);
  const firstDest = page.locator("select[name^=dest_]").first();
  await expect(firstDest).toBeVisible();
  const options = await firstDest.locator("option:not([disabled])").allTextContents();
  const current = await firstDest.inputValue();
  const values = await firstDest.locator("option:not([disabled])").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  const other = values.find((v) => v && v !== current)!;
  expect(options.length).toBeGreaterThan(1);
  await firstDest.selectOption(other);
  await page.getByRole("button", { name: "Enregistrer les affectations" }).click();
  await expect(page.getByText("1 ligne(s) mise(s) à jour.")).toBeVisible();

  // Journal d'audit intègre
  await page.goto("/admin/audit?verifier=1");
  await expect(page.getByText(/Chaîne intègre/)).toBeVisible();
});
