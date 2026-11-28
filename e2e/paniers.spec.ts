import { expect, test, type Page } from "@playwright/test";
import { db, login } from "./helpers";
import { CODE_4, basketItem, publishViaUi } from "./paniers-helpers";

test.skip(process.env.E2E_BASKETS !== "1", "Le parcours exige le mode retrait libre.");

test("un seul compte réserve le panier ; annulation et remise vérifiée en boutique", async ({ browser, page: bakery }) => {
  const neighbor = await browser.newPage();
  const rider = await browser.newPage();
  try {
    const email = "voisin@paniers.loopain.test";
    const password = "voisin-panier-test-2026";
    await neighbor.goto("/inscription/retrait");
    await neighbor.getByLabel("Votre nom").fill("Voisin du quartier");
    await neighbor.getByLabel("E-mail").fill(email);
    await neighbor.getByLabel(/Mot de passe/).fill(password);
    await neighbor.getByRole("checkbox").check();
    await neighbor.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(neighbor.getByText(/Votre compte est créé/)).toBeVisible();
    await Promise.all([
      login(neighbor, email, password),
      login(rider, "collecteur@miette.test"),
      login(bakery, "roquette@miette.test"),
    ]);
    await expect(rider).toHaveURL(/\/paniers$/);

    // Publication depuis l'écran d'origine « Ce soir » : le panier apparaît aussitôt, sans défilement
    const title = "Panier du quartier";
    await publishViaUi(bakery, { title, price: "3,50", note: "Pain du jour" });
    await expect(bakery.getByText("Panier publié.")).toBeInViewport();
    await expect(bakery.getByRole("heading", { name: title }).first()).toBeInViewport();
    await expect(bakery.getByText("Disponible").first()).toBeInViewport();
    await Promise.all([neighbor.reload(), rider.reload()]);
    const reserve = async (page: Page) => {
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/paniers"),
        page.getByRole("button", { name: "Réserver ce panier" }).click(),
      ]);
    };
    await Promise.all([reserve(neighbor), reserve(rider)]);

    const owner = await db.basket.findFirstOrThrow({ where: { title, status: "RESERVE" }, include: { picker: true } });
    expect(await db.auditLog.count({ where: { entityId: owner.id, action: "PANIER_RESERVE" } })).toBe(1);
    const winner = owner.picker?.email === email ? neighbor : rider;
    const other = winner === neighbor ? rider : neighbor;
    await expect(winner.getByText("Code à montrer à la boulangerie")).toBeVisible();
    await expect(other.getByText("Code à montrer à la boulangerie")).toHaveCount(0);
    await expect(other.getByRole("button", { name: "Réserver ce panier" })).toHaveCount(0);

    await winner.getByRole("button", { name: "Annuler ma réservation" }).click();
    await expect.poll(async () => (await db.basket.findUniqueOrThrow({ where: { id: owner.id } })).status).toBe("DISPONIBLE");
    await other.reload();
    await reserve(other);
    const code = await other.getByText("Code à montrer à la boulangerie").locator("strong").innerText();
    expect(code).toMatch(CODE_4); // 4 caractères, sans caractères qui se ressemblent
    await bakery.goto("/boulangerie/paniers");
    const item = basketItem(bakery, title);
    await item.getByLabel(/Code de retrait/).fill(code.toLowerCase()); // saisie en minuscules acceptée
    await item.getByRole("button", { name: "Confirmer la remise" }).click();
    await expect(item.getByText("Récupéré", { exact: true })).toBeVisible();
    const handedOver = await db.basket.findUniqueOrThrow({ where: { id: owner.id } });
    expect(handedOver.status).toBe("RECUPERE");
    expect(handedOver.pickerId).not.toBe(owner.pickerId);
    expect(handedOver.pickupCode).toBeNull();
  } finally {
    await Promise.all([neighbor.close(), rider.close()]);
  }
});
