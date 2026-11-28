import { expect, test, type Page } from "@playwright/test";
import { parisDay, parisTime } from "../lib/domain/time";
import { db, login } from "./helpers";

test.skip(process.env.E2E_BASKETS !== "1", "Le parcours exige le mode retrait libre.");

const asParisInput = (instant: Date) => `${parisDay(instant)}T${parisTime(instant)}`;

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

    const title = "Panier du quartier";
    await bakery.getByLabel("Nom du panier").fill(title);
    await bakery.getByLabel("Quantité dans le panier").fill("3 baguettes");
    await bakery.getByLabel(/Contenu et informations/).fill("Pain du jour");
    await bakery.getByLabel(/Prix total/).fill("3.50");
    await bakery.getByLabel(/Début du retrait/).fill(asParisInput(new Date(Date.now() - 60_000)));
    await bakery.getByLabel(/Fin du retrait/).fill(asParisInput(new Date(Date.now() + 3_600_000)));
    await bakery.getByRole("button", { name: "Publier le panier" }).click();
    await expect(bakery.getByText("Panier publié.")).toBeVisible();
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
    await bakery.reload();
    await bakery.getByLabel(/Code de retrait/).fill(code);
    await bakery.getByRole("button", { name: "Confirmer la remise" }).click();
    await expect(bakery.getByText("Récupéré", { exact: true })).toBeVisible();
    const handedOver = await db.basket.findUniqueOrThrow({ where: { id: owner.id } });
    expect(handedOver.status).toBe("RECUPERE");
    expect(handedOver.pickerId).not.toBe(owner.pickerId);
    expect(handedOver.pickupCode).toBeNull();
  } finally {
    await Promise.all([neighbor.close(), rider.close()]);
  }
});
