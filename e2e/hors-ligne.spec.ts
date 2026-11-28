import { expect, test } from "@playwright/test";
import { fillCashIfSale, login } from "./helpers";

test("mode hors ligne : saisie d'un enlèvement sans réseau puis synchronisation", async ({ page, context }) => {
  await login(page, "collecteur@miette.test");
  await page.goto("/collecteur");
  // Attendre que le service worker contrôle la page, puis recharger pour précharger la tournée
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const next = page.getByRole("link", { name: /Arrêt suivant/ });
  const href = await next.getAttribute("href");
  const stopName = (await next.textContent())!.replace("Arrêt suivant : ", "");

  // Préchargement de la fiche arrêt et de ses scripts par le service worker
  await page.waitForFunction(
    async (h) => !!(await caches.match(location.origin + h, { cacheName: "miette-pages", ignoreVary: true })),
    href,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(2000);

  await context.setOffline(true);
  await page.goto(href!); // servie par le cache du service worker
  await expect(page.getByRole("heading", { name: new RegExp(stopName) })).toBeVisible();
  await page.getByRole("radio", { name: "Collecté" }).click();
  await page.locator("input[id^=w-]").first().fill("5");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await fillCashIfSale(page);
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText(/Pas de réseau : enlèvement gardé sur le téléphone/)).toBeVisible();

  await page.goto("/collecteur");
  await expect(page.getByText(/Hors ligne · 1 enregistrement sur cet appareil, en attente d’envoi/)).toBeVisible();
  await expect(page.getByText("Enregistré sur cet appareil")).toBeVisible();

  // Retour du réseau : synchronisation automatique
  await context.setOffline(false);
  await expect(page.getByText(/en attente d’envoi/)).toBeHidden({ timeout: 15_000 });
  await page.reload();
  const card = page.getByRole("listitem").filter({ hasText: stopName });
  await expect(card.getByText("Collecté", { exact: true })).toBeVisible();
});

test("session expirée pendant la saisie : l'enlèvement est gardé sur l'appareil, jamais présenté comme enregistré", async ({ page, context }) => {
  await login(page, "collecteur@miette.test");
  await page.getByRole("link", { name: /Arrêt suivant/ }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: "Collecté" }).click();
  await page.locator("input[id^=w-]").first().fill("4");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await fillCashIfSale(page);
  await context.clearCookies(); // la session disparaît (expiration, déconnexion ailleurs…)
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText(/Session expirée : reconnectez-vous/)).toBeVisible();
  await expect(page.getByText("Enlèvement enregistré.")).toHaveCount(0);
});
