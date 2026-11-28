import { expect, test } from "@playwright/test";
import { fillCashIfSale, login } from "./helpers";

test("parcours collecteur : tournée, carte, enlèvement avec pesée et HACCP", async ({ page }) => {
  await login(page, "collecteur@miette.test");
  await expect(page.getByText("arrêts faits")).toBeVisible();
  await expect(page.getByRole("list", { name: "Arrêts dans l'ordre de la tournée" }).getByRole("listitem")).not.toHaveCount(0);

  // Carte
  await page.getByRole("link", { name: "Carte" }).click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator(".leaflet-marker-icon").first()).toBeVisible();
  await page.getByRole("link", { name: "Arrêts" }).click();

  // Premier arrêt
  await page.getByRole("link", { name: /Arrêt suivant/ }).click();
  await expect(page.getByText("Déclaré par la boulangerie")).toBeVisible();
  await page.getByRole("radio", { name: "Collecté" }).click();
  await page.getByLabel(/^Pain/).fill("6,4");
  await page.getByLabel("Température de transport (°C)").fill("14");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await fillCashIfSale(page);
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText("Enlèvement enregistré.")).toBeVisible();
  await expect(page).toHaveURL(/\/collecteur(\/arret\/.+)?$/);

  await page.goto("/collecteur");
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
  await expect(page.getByText("En cours")).toBeVisible();
});

test("validation : contrôle visuel obligatoire", async ({ page }) => {
  await login(page, "collecteur@miette.test");
  await page.getByRole("link", { name: /Arrêt suivant/ }).click();
  await page.getByRole("radio", { name: "Collecté" }).click();
  await page.locator("input[id^=w-]").first().fill("3");
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText("Le contrôle visuel est obligatoire.")).toBeVisible();
});
