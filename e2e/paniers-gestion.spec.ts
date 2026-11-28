import { expect, test, type Page } from "@playwright/test";
import { db, login } from "./helpers";
import { CODE_4, basketItem, createPicker, loginPicker, publishViaUi, seedBasket } from "./paniers-helpers";

test.skip(process.env.E2E_BASKETS !== "1", "Le parcours exige le mode retrait libre.");

const CATEGORIES = ["Pain", "Viennoiseries", "Pâtisseries", "Autre"] as const;
const thumb = (page: Page, label: string) => page.getByRole("button", { name: new RegExp(`^${label}( \\(.*\\))?$`) });
const publishButton = (page: Page) => page.getByRole("button", { name: /Publier le panier|Enregistrer les modifications/ });

test("désélection : « Ajouté » retire le produit ; récapitulatif, compteur et vignettes suivent, pour toutes les catégories", async ({ page }) => {
  await login(page, "roquette@miette.test");
  await page.goto("/boulangerie/paniers");
  await page.waitForLoadState("networkidle");
  const empty = page.getByText("Choisissez une catégorie, ajustez la quantité, publiez.");
  await expect(empty).toBeVisible();
  await expect(publishButton(page)).toBeDisabled();

  // Ajout de chaque catégorie, une à une
  for (const [i, label] of CATEGORIES.entries()) {
    await thumb(page, label).click();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ajouté" })).toBeVisible();
    await expect(thumb(page, label)).toHaveAccessibleName(new RegExp(`^${label} \\(`)); // la vignette porte la coche et la quantité
    await expect(publishButton(page)).toContainText(String(i + 1)); // compteur
    await expect(empty).toBeHidden();
  }
  await expect(page.getByText(/Pain\s+2\s*kg.*Viennoiseries\s+1\s*pièce.*Pâtisseries\s+1\s*pièce.*Autre\s+1\s*kg/s)).toBeVisible();

  // Désélection, catégorie par catégorie, par le bouton « Ajouté »
  for (const [i, label] of [...CATEGORIES].reverse().entries()) {
    await thumb(page, label).click(); // changer de catégorie ne modifie pas le panier
    await expect(page.getByRole("button", { name: "Ajouté" })).toBeVisible();
    await page.getByRole("button", { name: "Ajouté" }).click();
    await expect(page.getByRole("button", { name: "Ajouter", exact: true })).toBeVisible();
    await expect(thumb(page, label)).toHaveAccessibleName(label); // plus de coche ni de quantité
    const left = CATEGORIES.length - 1 - i;
    if (left > 0) {
      await expect(publishButton(page)).toContainText(String(left));
      await expect(page.getByText(new RegExp(`\\b${label}\\s+\\d`))).toHaveCount(0); // retiré du récapitulatif
    }
  }
  await expect(empty).toBeVisible();
  await expect(publishButton(page)).toBeDisabled();

  // Changer de catégorie seul ne sélectionne rien
  await thumb(page, "Pâtisseries").click();
  await thumb(page, "Autre").click();
  await expect(empty).toBeVisible();
});

const BAKERY = "roquette@miette.test";
const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;
const byTitle = (title: string) => db.basket.findFirstOrThrow({ where: { title } });

for (const [name, viewport] of [["mobile", { width: 390, height: 844 }], ["ordinateur", { width: 1280, height: 800 }]] as const) {
  test(`publication (${name}) : « Panier publié » et le panier s’affichent aussitôt, en tête de « Mes paniers »`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await login(page, BAKERY);
    const first = `Premier ${uid()}`;
    const second = `Second ${uid()}`;
    await seedBasket(BAKERY, first);
    await publishViaUi(page, { title: second, price: "4,00" });
    await expect(page.getByText("Panier publié.")).toBeInViewport();
    await expect(page.getByText(second).first()).toBeInViewport();
    await expect(page.getByText("Disponible").first()).toBeInViewport();
    await expect(page.getByRole("link", { name: "Voir le panier" })).toBeVisible();
    await page.screenshot({ path: `docs/captures-paniers/apres-publication-${name}.png` });
    await page.getByRole("link", { name: "Voir le panier" }).click();
    await page.goto("/boulangerie/paniers");
    await expect(page.locator("#mes-paniers ~ ul > li").first()).toContainText(second); // le plus récent d'abord
    await expect(basketItem(page, first)).toBeVisible();
  });
}

test("modifier : formulaire prérempli, enregistré sur le même panier", async ({ page }) => {
  await login(page, BAKERY);
  const title = `Modif ${uid()}`;
  await publishViaUi(page, { title, price: "3,00", note: "Sonner" });
  const before = await byTitle(title);
  await page.goto("/boulangerie/paniers");
  await basketItem(page, title).getByRole("link", { name: "Modifier" }).click();
  await expect(page).toHaveURL(/modifier=/);
  await expect(page.getByLabel("Nom du panier (facultatif)")).toHaveValue(title);
  await expect(page.getByRole("button", { name: "Ajouté" })).toBeVisible(); // le pain est déjà sélectionné
  await expect(page.getByLabel("Prix du panier en euros")).toHaveValue(/3[.,]00?/);
  await page.getByLabel("Prix du panier en euros").fill("5,00");
  await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(page.getByText("Panier modifié.")).toBeVisible();
  const after = await db.basket.findUniqueOrThrow({ where: { id: before.id } });
  expect(after.priceCents).toBe(500);
  expect(await db.basket.count({ where: { title } })).toBe(1); // pas de doublon
  expect(await db.auditLog.count({ where: { entityId: before.id, action: "PANIER_MODIFIE" } })).toBe(1);
});

test("retirer : non réservé direct ; réservé avec confirmation ; reste listé « Retiré » ; invisible des clients", async ({ page, browser }) => {
  await login(page, BAKERY);
  const free = `Libre ${uid()}`;
  const booked = `Reserve ${uid()}`;
  const b1 = await seedBasket(BAKERY, free);
  const email = await createPicker("retrait");
  const picker = await db.user.findUniqueOrThrow({ where: { email } });
  const b2 = await seedBasket(BAKERY, booked, { status: "RESERVE", pickerId: picker.id, pickupCode: "K7M4" });
  await page.goto("/boulangerie/paniers");

  await basketItem(page, free).getByRole("button", { name: "Retirer" }).click();
  await expect(basketItem(page, free).getByText("Retiré", { exact: true })).toBeVisible();
  expect((await db.basket.findUniqueOrThrow({ where: { id: b1.id } })).status).toBe("RETIRE");

  await basketItem(page, booked).getByRole("button", { name: "Retirer" }).click();
  await expect(basketItem(page, booked).getByText(/annule sa réservation/)).toBeVisible();
  await basketItem(page, booked).getByRole("button", { name: "Annuler" }).click(); // on peut renoncer
  expect((await db.basket.findUniqueOrThrow({ where: { id: b2.id } })).status).toBe("RESERVE");
  await basketItem(page, booked).getByRole("button", { name: "Retirer" }).click();
  await basketItem(page, booked).getByRole("button", { name: "Oui, retirer" }).click();
  await expect(basketItem(page, booked).getByText("Retiré", { exact: true })).toBeVisible();

  const client = await browser.newPage();
  try {
    await loginPicker(client, email);
    await client.goto("/paniers");
    await expect(client.getByText(free)).toHaveCount(0);
    await expect(client.getByText("Code à montrer à la boulangerie")).toHaveCount(0);
  } finally {
    await client.close();
  }
});

test("supprimer : confirmation, masqué de la liste, trace conservée ; pas d’action sur réservé ni récupéré", async ({ page }) => {
  await login(page, BAKERY);
  const gone = `Suppr ${uid()}`;
  const reserved = `Resa ${uid()}`;
  const done = `Fini ${uid()}`;
  const b = await seedBasket(BAKERY, gone);
  const picker = await db.user.findUniqueOrThrow({ where: { email: await createPicker("suppr") } });
  await seedBasket(BAKERY, reserved, { status: "RESERVE", pickerId: picker.id, pickupCode: "M4K7" });
  await seedBasket(BAKERY, done, { status: "RECUPERE", pickerId: picker.id });
  await page.goto("/boulangerie/paniers");

  await expect(basketItem(page, reserved).getByRole("button", { name: "Supprimer" })).toHaveCount(0);
  await expect(basketItem(page, reserved).getByRole("link", { name: "Modifier" })).toHaveCount(0);
  for (const name of ["Modifier", "Retirer", "Supprimer"]) {
    await expect(basketItem(page, done).getByRole(name === "Modifier" ? "link" : "button", { name })).toHaveCount(0);
  }
  await expect(basketItem(page, done)).toBeVisible(); // historique conservé

  await basketItem(page, gone).getByRole("button", { name: "Supprimer" }).click();
  await basketItem(page, gone).getByRole("button", { name: "Annuler" }).click();
  await expect(basketItem(page, gone)).toBeVisible(); // annulation : rien n'est supprimé
  await basketItem(page, gone).getByRole("button", { name: "Supprimer" }).click();
  await basketItem(page, gone).getByRole("button", { name: "Oui, supprimer" }).click();
  await expect(basketItem(page, gone)).toHaveCount(0);
  const row = await db.basket.findUniqueOrThrow({ where: { id: b.id } });
  expect(row.deletedAt).not.toBeNull();
  expect(row.status).toBe("RETIRE");
  expect(await db.auditLog.count({ where: { entityId: b.id, action: "PANIER_SUPPRIME" } })).toBe(1);
});

test("réservation simultanée : modification et suppression refusées avec un message clair", async ({ page }) => {
  await login(page, BAKERY);
  const title = `Course ${uid()}`;
  await publishViaUi(page, { title });
  const b = await byTitle(title);
  const picker = await db.user.findUniqueOrThrow({ where: { email: await createPicker("course") } });

  // Le formulaire de modification est ouvert, puis un client réserve avant l'enregistrement
  await page.goto(`/boulangerie/paniers?modifier=${b.id}`);
  await page.waitForLoadState("networkidle");
  await db.basket.update({ where: { id: b.id }, data: { status: "RESERVE", pickerId: picker.id, pickupCode: "R2T9" } });
  await page.getByLabel("Nom du panier (facultatif)").fill("Renommé trop tard");
  await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(page.getByText(/vient d’être réservé/)).toBeVisible();
  const after = await db.basket.findUniqueOrThrow({ where: { id: b.id } });
  expect(after.title).toBe(title); // rien n'a été écrasé
  expect(after.status).toBe("RESERVE");
  expect(after.pickerId).toBe(picker.id);

  // Suppression d'un panier affiché « disponible » devenu réservé entre-temps
  const second = `Course2 ${uid()}`;
  const b2 = await seedBasket(BAKERY, second);
  await page.goto("/boulangerie/paniers");
  await basketItem(page, second).getByRole("button", { name: "Supprimer" }).click();
  await db.basket.update({ where: { id: b2.id }, data: { status: "RESERVE", pickerId: picker.id, pickupCode: "Q3W6" } });
  await basketItem(page, second).getByRole("button", { name: "Oui, supprimer" }).click();
  await expect(page.getByText(/vient d’être réservé|ne peut plus être supprimé/)).toBeVisible();
  const kept = await db.basket.findUniqueOrThrow({ where: { id: b2.id } });
  expect(kept.deletedAt).toBeNull();
  expect(kept.status).toBe("RESERVE");
});

test("code à 4 caractères : visible côté client, vérifié dans le bon panier, limité en essais ; ancien code valide", async ({ page, browser }) => {
  await login(page, BAKERY);
  const email = await createPicker("code");
  const picker = await db.user.findUniqueOrThrow({ where: { email } });
  const title = `Code ${uid()}`;
  await db.basket.updateMany({ where: { status: "DISPONIBLE" }, data: { status: "RETIRE" } }); // seul ce panier reste proposé
  await seedBasket(BAKERY, title);

  const client = await browser.newPage();
  try {
    await loginPicker(client, email);
    await client.goto("/paniers");
    await client.getByRole("button", { name: "Réserver ce panier" }).first().click();
    const code = (await client.getByText("Code à montrer à la boulangerie").first().locator("strong").innerText()).trim();
    expect(code).toMatch(CODE_4);
    await expect(client.getByText("Mes retraits")).toBeVisible();
  } finally {
    await client.close();
  }
  const b = await db.basket.findFirstOrThrow({ where: { pickerId: picker.id, status: "RESERVE" } });
  const li = () => basketItem(page, b.title);
  await page.goto("/boulangerie/paniers");
  const wrong = b.pickupCode === "AAAA" ? "BBBB" : "AAAA";
  const attempt = async (value: string) => {
    await li().getByLabel(/Code de retrait/).fill(value);
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/boulangerie/paniers"),
      li().getByRole("button", { name: "Confirmer la remise" }).click(),
    ]);
  };
  for (let i = 0; i < 5; i++) {
    await attempt(wrong);
    await expect(li().getByText("Vérifiez le code et le créneau de retrait.")).toBeVisible();
  }
  // 6e essai : bloqué, même avec le bon code, jusqu'à la fin de la fenêtre
  await attempt(b.pickupCode!.toLowerCase());
  await expect(li().getByText(/Trop d’essais/)).toBeVisible();
  expect((await db.basket.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("RESERVE");
  await db.rateLimitHit.deleteMany({});

  // Réservation en cours avec l'ancien code à 10 caractères hexadécimaux : toujours acceptée
  const legacy = `Ancien ${uid()}`;
  const old = await seedBasket(BAKERY, legacy, { status: "RESERVE", pickerId: picker.id, pickupCode: "A1B2C3D4E5" });
  await page.goto("/boulangerie/paniers");
  await basketItem(page, legacy).getByLabel(/Code de retrait/).fill("a1b2c3d4e5");
  await basketItem(page, legacy).getByRole("button", { name: "Confirmer la remise" }).click();
  await expect(basketItem(page, legacy).getByText("Récupéré", { exact: true })).toBeVisible();
  expect((await db.basket.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("RECUPERE");
});
