import { expect, test } from "@playwright/test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { db, login, PASSWORD } from "./helpers";

/** Dernier e-mail (stub local) envoyé à une adresse */
function lastMailTo(email: string): string {
  const dir = path.join(process.cwd(), ".mail-outbox");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(`${email}.txt`))
    .map((f) => path.join(dir, f))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs);
  return readFileSync(files.at(-1)!, "utf8");
}

test("inscription d'une boulangerie, validation par l'admin, puis connexion", async ({ page }) => {
  const email = `bonpain-${Date.now()}@exemple.fr`;
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Rejoindre le pilote" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom de la boulangerie").fill("Au Bon Grain e2e");
  await page.getByLabel("Adresse").fill("3 rue Keller");
  await page.getByLabel("Code postal").fill("75011");
  await page.getByLabel("Prénom et nom").fill("Léa Martin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText(/votre demande est enregistrée/i)).toBeVisible();

  // Tant que l'admin n'a pas validé, la connexion est refusée
  await page.goto("/connexion");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Email ou mot de passe incorrect.")).toBeVisible();

  // L'admin valide
  await login(page, "admin@miette.test");
  await expect(page.getByRole("link", { name: /inscription.*à valider/ })).toBeVisible();
  await page.goto("/admin/boulangeries");
  const row = page.getByRole("row").filter({ hasText: "Au Bon Grain e2e" });
  await row.getByRole("button", { name: "Valider l’inscription" }).click();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Se déconnecter" }).click();

  // La boulangerie peut se connecter
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/boulangerie/);
});

test("mot de passe oublié : lien par e-mail, nouveau mot de passe, lien à usage unique", async ({ page }) => {
  const email = "canal@miette.test";
  await page.goto("/connexion");
  await page.getByRole("link", { name: /Mot de passe oublié/ }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByText(/Si un compte existe avec cette adresse/)).toBeVisible();

  const link = /https?:\/\/\S+\/reinitialiser\?token=[\w-]+/.exec(lastMailTo(email))![0];
  const url = new URL(link);
  await page.goto(url.pathname + url.search);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nouveau mot de passe").fill("nouveau-pain-2026");
  await page.getByLabel("Confirmer le mot de passe").fill("nouveau-pain-2026");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page.getByText(/Votre mot de passe a été changé/)).toBeVisible();

  // Le lien ne sert qu'une fois
  await page.goto(url.pathname + url.search);
  await expect(page.getByText(/Ce lien n’est plus valable/)).toBeVisible();

  // Connexion avec le nouveau mot de passe, puis remise de l'ancien pour les autres tests
  await page.goto("/connexion");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("nouveau-pain-2026");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/boulangerie/);
  const bcrypt = await import("bcryptjs");
  await db.user.update({ where: { email }, data: { passwordHash: await bcrypt.hash(PASSWORD, 10) } });
});

test("une adresse inconnue reçoit la même réponse (pas de fuite d'information)", async ({ page }) => {
  await page.goto("/mot-de-passe-oublie");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("inconnu@exemple.fr");
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByText(/Si un compte existe avec cette adresse/)).toBeVisible();
});

test("la page de connexion explique ce que fait le service et la modalité de paiement", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page.getByText(/Déclarez vos invendus avant 17\s*h\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ce que nous faisons" })).toBeVisible();
  await expect(page.getByText("Vous déclarez avant 17 h")).toBeVisible();
  await expect(page.getByText(/Un collecteur passe entre 17 h 30 et 19 h 30/)).toBeVisible();
  await expect(page.getByText("Chaque collecte est tracée")).toBeVisible();
  await expect(page.getByText("Rien n’est jeté")).toHaveCount(0);
  await expect(page.getByText(/se règlent en espèces/)).toBeVisible();
});
