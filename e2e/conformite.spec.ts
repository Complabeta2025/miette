import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";
import { LEGAL_VERSION } from "../lib/legal";

test("accueil public : texte du pilote, pas de promesse absolue, liens légaux et actions attendues", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page.getByText(/Déclarez vos invendus avant 17\s*h\./)).toBeVisible();
  await expect(page.getByText(/entre 17\s*h\s*30 et 19\s*h\s*30/).first()).toBeVisible();
  await expect(page.getByText("Rien n’est jeté")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Rejoindre le pilote" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Mot de passe oublié/ })).toBeVisible();
  const footer = page.getByRole("navigation", { name: "Informations légales" });
  for (const l of ["Mentions légales", "CGU", "Confidentialité", "Cookies et stockage local", "Contact"]) {
    await expect(footer.getByRole("link", { name: l })).toBeVisible();
  }
});

test("pages légales : brouillon signalé, champs manquants « À valider », aucune mention inventée", async ({ page }) => {
  for (const [path, h1] of [
    ["/mentions-legales", "Mentions légales"],
    ["/cgu", "Conditions générales d’utilisation"],
    ["/confidentialite", "Politique de confidentialité"],
    ["/cookies", "Cookies et stockage local"],
    ["/contact", "Contact"],
  ] as const) {
    const res = await page.goto(path);
    expect(res!.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible();
  }
  await page.goto("/mentions-legales");
  await expect(page.getByRole("note")).toContainText("Brouillon");
  await expect(page.getByText(/À valider : dénomination de l’éditeur/)).toBeVisible();
  await page.goto("/cgu");
  await expect(page.getByText(/seul mode de règlement pendant le pilote est l’espèce/)).toBeVisible();
  await expect(page.getByText(/À valider : rôles dans la vente/)).toBeVisible();
});

test("aucun traceur : aucune requête tierce, aucun cookie hors authentification, aucun stockage navigateur", async ({ page, context }) => {
  const foreign: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["localhost", "127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http")) foreign.push(r.url());
  });
  for (const p of ["/connexion", "/inscription", "/mot-de-passe-oublie", "/cgu", "/cookies"]) {
    await page.goto(p);
    await page.waitForLoadState("networkidle");
  }
  expect(foreign).toEqual([]);
  const names = (await context.cookies()).map((c) => c.name);
  expect(names.filter((n) => !/authjs|next-auth/i.test(n))).toEqual([]);
  const ls = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
  expect(ls).toEqual({ local: [], session: [] });
});

test("espaces privés : jamais indexables, préproduction/dev entièrement noindex", async ({ request }) => {
  const r = await request.get("/connexion");
  expect(r.headers()["x-robots-tag"]).toMatch(/noindex/);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \//);
  expect((await request.get("/sitemap.xml")).status()).toBe(200);
});

test("CGU : un compte sans acceptation à jour est bloqué jusqu'à acceptation, version et date enregistrées", async ({ page }) => {
  const email = "oberkampf@miette.test";
  await db.user.update({ where: { email }, data: { termsVersion: null, termsAcceptedAt: null } });
  await login(page, email);
  await expect(page).toHaveURL(/\/compte\/cgu/);
  await page.goto("/boulangerie");
  await expect(page).toHaveURL(/\/compte\/cgu/); // l'espace reste inaccessible
  await page.getByRole("button", { name: "Accepter et continuer" }).click(); // case obligatoire
  await expect(page).toHaveURL(/\/compte\/cgu/);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accepter et continuer" }).click();
  await expect(page).toHaveURL(/\/boulangerie/);
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  expect(u.termsVersion).toBe(LEGAL_VERSION);
  expect(u.termsAcceptedAt).not.toBeNull();
  expect(await db.auditLog.count({ where: { action: "CGU_ACCEPTEES", entityId: u.id } })).toBe(1);
});

test("inscription : les CGU sont une case distincte, leur version est enregistrée", async ({ page }) => {
  await db.rateLimitHit.deleteMany({});
  const email = `cgu-${Date.now()}@exemple.fr`;
  await page.goto("/inscription");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom de la boulangerie").fill("Boulangerie CGU e2e");
  await page.getByLabel("Adresse").fill("3 rue Keller");
  await page.getByLabel("Code postal").fill("75011");
  await page.getByLabel("Prénom et nom").fill("Test CGU");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("button", { name: "Créer mon compte" }).click(); // sans case : bloqué par le navigateur
  await expect(page.getByText(/votre demande est enregistrée/i)).toHaveCount(0);
  await page.getByRole("checkbox", { name: /conditions générales/ }).check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText(/votre demande est enregistrée/i)).toBeVisible();
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  expect(u.termsVersion).toBe(LEGAL_VERSION);
  expect(u.active).toBe(false); // en attente de validation par l'admin
});

test("limitation des tentatives : verrouillage après des échecs répétés, message sans fuite d'information", async ({ page }) => {
  const email = "canal@miette.test";
  await db.rateLimitHit.deleteMany({});
  await page.goto("/connexion");
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 9; i++) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Mot de passe").fill(`mauvais-${i}`);
    const submit = page.getByRole("button", { name: /Se connecter|Connexion…/ });
    const sent = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/connexion"));
    await submit.click();
    await sent;
    await expect(submit).toBeEnabled();
    await expect(page.getByRole("alert").filter({ hasText: /incorrect|Trop de tentatives/ })).toBeVisible();
  }
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("miette2026"); // même le bon mot de passe est refusé pendant le blocage
  await page.getByRole("button", { name: /Se connecter/ }).click();
  await expect(page.getByText(/Trop de tentatives/)).toBeVisible();
  // Nettoyage pour ne pas perturber les autres scénarios
  await db.rateLimitHit.deleteMany({});
});
