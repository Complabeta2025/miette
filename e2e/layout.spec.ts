import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const noOverflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe("ordinateur", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test("connexion : deux colonnes, formulaire à droite", async ({ page }) => {
    await page.goto("/connexion");
    const box = await page.getByLabel("Email").boundingBox();
    expect(box!.x).toBeGreaterThan(720);
    expect(await noOverflow(page)).toBe(true);
  });

  test("boulangerie : la page occupe la largeur de l'écran", async ({ page }) => {
    await login(page, "aligre@miette.test");
    const main = await page.locator("#contenu").boundingBox();
    expect(main!.width).toBeGreaterThan(1200);
    expect(await noOverflow(page)).toBe(true);
  });

  test("collecteur : la carte est affichée à côté de la liste", async ({ page }) => {
    await login(page, "collecteur@miette.test");
    await expect(page.locator(".leaflet-container").first()).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
  });
});

test.describe("téléphone", () => {
  test("collecteur : pas de carte intégrée à l'accueil, rien ne déborde", async ({ page }) => {
    await login(page, "collecteur@miette.test");
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    expect(await noOverflow(page)).toBe(true);
  });
});
