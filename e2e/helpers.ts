import { expect, type Page } from "@playwright/test";

export const PASSWORD = "miette2026";

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/connexion");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/connexion/);
}

import { PrismaClient } from "@prisma/client";

/** Accès direct à la base de test (préparation des scénarios) */
export const db = new PrismaClient();

/** Rend les déclarations possibles quelle que soit l'heure d'exécution des tests */
export async function openDeclarations(email: string) {
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  await db.bakery.update({ where: { id: u.bakeryId! }, data: { declarationCutoff: "23:59" } });
}

/** Si l'arrêt comporte une vente, saisit les espèces remises égales au montant dû affiché */
export async function fillCashIfSale(page: Page) {
  const cash = page.getByLabel("Espèces effectivement remises (€)");
  if (!(await cash.isVisible())) return;
  const text = await page.getByText(/Dû sur les quantités prises/).innerText();
  const due = text.replace(/.*:\s*/, "").replace(/[^\d,]/g, "");
  await cash.fill(due);
}
