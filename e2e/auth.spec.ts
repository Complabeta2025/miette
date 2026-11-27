import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("redirige vers la connexion sans session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/connexion/);
});

test("mauvais mot de passe", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Email").fill("admin@miette.test");
  await page.getByLabel("Mot de passe").fill("faux");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Email ou mot de passe incorrect.")).toBeVisible();
});

test("chaque rôle arrive dans son espace et ne peut pas entrer ailleurs", async ({ page }) => {
  await login(page, "roquette@miette.test");
  await expect(page).toHaveURL(/\/boulangerie/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/boulangerie/);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/connexion/);

  await login(page, "collecteur@miette.test");
  await expect(page).toHaveURL(/\/collecteur/);

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/connexion/);
  await login(page, "admin@miette.test");
  await expect(page).toHaveURL(/\/admin/);
});
