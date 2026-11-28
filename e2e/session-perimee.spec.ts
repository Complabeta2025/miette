import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";
import { LEGAL_VERSION } from "../lib/legal";

test("compte supprimé pendant la session : retour propre à la connexion, sans erreur", async ({ page }) => {
  // Compte jetable : on le connecte puis on le désactive, comme après une réinitialisation de la base
  const bcrypt = await import("bcryptjs");
  const bakery = await db.bakery.findFirstOrThrow({ where: { name: "Le Pain d'Aligre" } });
  const email = `jetable-${Date.now()}@miette.test`;
  const user = await db.user.create({
    data: { email, name: "Jetable", role: "BAKERY", bakeryId: bakery.id, passwordHash: await bcrypt.hash("miette2026", 10), termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() },
  });
  await login(page, email);
  await expect(page).toHaveURL(/\/boulangerie/);

  await db.user.delete({ where: { id: user.id } });
  await page.goto("/boulangerie");
  await expect(page).toHaveURL(/connexion/);
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();

  // La session périmée est bien fermée : on peut rouvrir /admin sans boucle de redirection
  await page.goto("/admin");
  await expect(page).toHaveURL(/connexion/);
});
