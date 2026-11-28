import { expect, test } from "@playwright/test";
import { login, openDeclarations } from "./helpers";

const EMAIL = "aligre@miette.test"; // boulangerie sans déclaration aujourd'hui dans le seed

test.beforeAll(async () => {
  await openDeclarations(EMAIL);
});

test("parcours boulangerie : déclarer, modifier, historique, signaler", async ({ page }) => {
  await login(page, EMAIL);
  await expect(page.getByRole("heading", { name: /Qu’avez-vous à donner/ })).toBeAttached();

  // Carrousel : on ajuste la quantité de pain (ce qui l'ajoute)
  await page.getByRole("button", { name: "Plus de Pain" }).click();
  await expect(page.getByRole("button", { name: "Ajouté" })).toBeVisible();

  // Vente : un prix est obligatoire
  await page.getByRole("radio", { name: "Vente" }).click();
  await page.getByRole("button", { name: /Envoyer ma déclaration/ }).click();
  await expect(page.getByText(/Indiquez le prix de vente/)).toBeVisible();
  await page.getByLabel("Prix de vente pour Pain").fill("2,50");
  await expect(page.getByText(/Paiement en espèces, remis en main propre par le collecteur/)).toBeVisible();
  await page.getByRole("button", { name: /Envoyer ma déclaration/ }).click();
  await expect(page.getByText("Déclaration du jour envoyée")).toBeVisible();
  await expect(page.getByText(/Pain\s:/)).toBeVisible();
  await expect(page.getByText(/Montant des ventes du jour/)).toBeVisible();
  await expect(page.getByText(/Paiement en espèces, remis en main propre/)).toBeVisible();

  // Modification : rien à déclarer
  await page.getByRole("button", { name: "Modifier ma déclaration" }).click();
  await page.getByRole("button", { name: "Rien à déclarer aujourd’hui" }).click();
  await expect(page.getByText("Rien à collecter aujourd’hui.", { exact: true })).toBeVisible();

  // Historique
  await page.getByRole("link", { name: "Historique" }).click();
  await expect(page.getByRole("heading", { name: "Historique" })).toBeVisible();
  await expect(page.getByText("Volume par semaine")).toBeVisible();

  // Signalement
  await page.getByRole("link", { name: "Signaler un problème" }).click();
  await page.getByLabel("Message").fill("Test e2e : quantité erronée");
  await page.getByLabel("Type de problème").selectOption("QUANTITE_ERRONEE");
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await expect(page.getByText("Signalement envoyé.")).toBeVisible();
});

test("après l'heure limite, la déclaration est verrouillée", async ({ page }) => {
  const { db } = await import("./helpers");
  const u = await db.user.findUniqueOrThrow({ where: { email: "canal@miette.test" } });
  await db.bakery.update({ where: { id: u.bakeryId! }, data: { declarationCutoff: "00:00" } });
  await login(page, "canal@miette.test");
  await expect(page.getByText(/heure limite de déclaration \(00:00\) est passée/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /Envoyer ma déclaration/ })).toHaveCount(0);
});
