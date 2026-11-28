import { expect, test } from "@playwright/test";
import { login } from "./helpers";

/**
 * Parcours critiques en lecture seule : exécutés aussi sur WebKit (iPhone) en CI.
 * Ils ne modifient aucune donnée, donc peuvent tourner sur n'importe quel navigateur à la suite des autres.
 */
const noOverflow = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("accueil et connexion : rendu, formulaire utilisable, pas de débordement", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeEditable();
  expect(await noOverflow(page)).toBe(true);
});

test("boulangerie : saisie et récapitulatif accessibles", async ({ page }) => {
  await login(page, "aligre@miette.test");
  await page.waitForLoadState("networkidle");
  // Selon l'heure et l'état de la tournée : saisie, modification, ou demande de correction après la limite
  await expect(page.getByRole("button", { name: /Envoyer ma déclaration|Modifier ma déclaration/ }).or(page.getByRole("link", { name: "Demander une correction" }))).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
});

test("collecteur : tournée visible, liens de navigation, rien ne déborde", async ({ page }) => {
  await login(page, "collecteur@miette.test");
  await expect(page.getByText("arrêts faits")).toBeVisible();
  await expect(page.getByRole("link", { name: "Google Maps" }).first()).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
});

test("admin : tableau de bord et plan des tournées", async ({ page }) => {
  await login(page, "admin@miette.test");
  await expect(page.getByRole("link", { name: "Tournées" })).toBeVisible();
  await page.goto("/admin/tournees");
  await expect(page.getByRole("heading", { name: /Tournées/ })).toBeVisible();
});
