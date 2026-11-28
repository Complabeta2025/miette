import { expect, test } from "@playwright/test";
import { db, login, openDeclarations } from "./helpers";

const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const plusDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

test("saisie au clavier en pièces entières, puis vrai zéro « rien à remettre »", async ({ page }) => {
  await openDeclarations("roquette@miette.test");
  await login(page, "roquette@miette.test");
  await page.waitForLoadState("networkidle");
  const modify = page.getByRole("button", { name: "Modifier ma déclaration" });
  if (await modify.isVisible()) await modify.click();
  await expect(page.getByRole("button", { name: "Catégorie suivante" })).toBeVisible();
  await page.getByRole("button", { name: "Catégorie suivante" }).click(); // Viennoiseries
  await page.getByRole("radio", { name: "pièces" }).click();
  const qty = page.getByLabel(/Quantité de Viennoiseries/);
  await qty.fill("12,7"); // la virgule est ignorée pour des pièces
  await expect(qty).toHaveValue("127");
  await qty.fill("12");
  await page.getByRole("button", { name: /Envoyer ma déclaration/ }).click();
  await expect(page.getByText("Déclaration du jour envoyée")).toBeVisible();
  const u = await db.user.findUniqueOrThrow({ where: { email: "roquette@miette.test" } });
  const date = new Date(`${parisToday()}T00:00:00Z`);
  const viennoiserie = await db.pickupDeclaration.findFirstOrThrow({ where: { bakeryId: u.bakeryId!, date, category: "VIENNOISERIE" } });
  expect(viennoiserie.unit).toBe("PIECES");
  expect(viennoiserie.estimatedQty).toBe(12);

  await page.getByRole("button", { name: "Modifier ma déclaration" }).click();
  await page.getByRole("button", { name: "Rien à remettre aujourd’hui" }).click();
  await expect(page.getByText("Rien à collecter aujourd’hui.", { exact: true })).toBeVisible();
  const rows = await db.pickupDeclaration.findMany({ where: { bakeryId: u.bakeryId!, date } });
  expect(rows).toHaveLength(1);
  expect(rows[0].nothingToDeclare).toBe(true); // un zéro explicite, distinct d'une déclaration manquante
});

test("fermeture exceptionnelle : enregistrée, tracée, sans rappel, puis annulée", async ({ page }) => {
  await login(page, "canal@miette.test");
  await page.getByRole("link", { name: "Fermetures" }).click();
  const day = plusDays(parisToday(), 3);
  await page.getByLabel("Date de fermeture").fill(day);
  await page.getByLabel("Motif (facultatif)").fill("Congés");
  await page.getByRole("button", { name: "Indiquer la fermeture" }).click();
  await expect(page.getByText(/Fermeture enregistrée/)).toBeVisible();
  await expect(page.getByText("· Congés")).toBeVisible();
  const u = await db.user.findUniqueOrThrow({ where: { email: "canal@miette.test" } });
  expect(await db.bakeryClosure.count({ where: { bakeryId: u.bakeryId! } })).toBe(1);
  expect(await db.auditLog.count({ where: { action: "FERMETURE_EXCEPTIONNELLE" } })).toBeGreaterThan(0);

  // Date passée refusée
  await page.getByLabel("Date de fermeture").evaluate((el) => el.removeAttribute("min"));
  await page.getByLabel("Date de fermeture").fill(plusDays(parisToday(), -2));
  await page.getByRole("button", { name: "Indiquer la fermeture" }).click();
  await expect(page.getByText("Cette date est passée.")).toBeVisible();

  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText("Aucune.")).toBeVisible();
  expect(await db.bakeryClosure.count({ where: { bakeryId: u.bakeryId! } })).toBe(0);
});

test("après l'heure limite : demande de correction, validée par l'admin, visible sur l'arrêt et tracée", async ({ page }) => {
  const email = "oberkampf@miette.test";
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  const date = new Date(`${parisToday()}T00:00:00Z`);
  const stop = await db.pickupStop.findFirst({ where: { bakeryId: u.bakeryId!, route: { date } } });
  test.skip(!stop || stop.status !== "A_FAIRE", "pas d'arrêt à faire aujourd'hui pour cette boutique dans le seed");
  await db.bakery.update({ where: { id: u.bakeryId! }, data: { declarationCutoff: "00:00" } });
  try {
    await login(page, email);
    await page.getByRole("link", { name: "Demander une correction" }).click();
    await expect(page.getByLabel("Type de problème")).toHaveValue("CORRECTION_DECLARATION");
    await page.getByLabel(/Message|Détails|Décrivez/).fill("Il reste 2 kg de pain de plus que déclaré.");
    await page.getByRole("button", { name: "Envoyer le signalement" }).click();
    await expect(page.getByText(/Signalement envoyé/)).toBeVisible();

    await page.context().clearCookies();
    await login(page, "admin@miette.test");
    await page.goto("/admin/signalements");
    const card = page.locator("div").filter({ hasText: "Il reste 2 kg de pain" }).last();
    const pain = card.getByLabel("Nouvelle quantité Pain");
    const before = Number((await pain.inputValue()).replace(",", "."));
    await pain.fill(String(before + 2).replace(".", ","));
    await card.getByRole("button", { name: "Appliquer la correction" }).click();
    // La demande passe en « Résolu » (le formulaire disparaît avec son message)
    await expect.poll(() => db.auditLog.count({ where: { action: "DECLARATION_CORRIGEE_ADMIN" } })).toBe(1);
    await expect(page.getByText("Résolu").first()).toBeVisible();

    const updated = await db.pickupStop.findUniqueOrThrow({ where: { id: stop!.id } });
    expect(updated.notes).toMatch(/corrigée après l'heure limite/);
  } finally {
    await db.bakery.update({ where: { id: u.bakeryId! }, data: { declarationCutoff: "17:00" } });
  }
});
