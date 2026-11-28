import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";

/**
 * Scénarios de capacité et d'espèces (exécutés après les autres : ils remplacent la tournée du jour).
 * Le vélo-cargo du seed a 80 kg de capacité.
 */
const EMAILS = ["roquette@miette.test", "oberkampf@miette.test", "petrin@miette.test", "canal@miette.test"];

async function today() {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  return new Date(`${d}T00:00:00Z`);
}

async function resetDay(decls: { email: string; kg: number; mode?: "DON" | "VENTE"; unit?: "KG" | "PIECES"; qty?: number; price?: number; category?: "PAIN" | "VIENNOISERIE" }[]) {
  const date = await today();
  await db.route.deleteMany({ where: { date } });
  await db.pickupDeclaration.deleteMany({ where: { date } });
  for (const d of decls) {
    const u = await db.user.findUniqueOrThrow({ where: { email: d.email } });
    const qty = d.qty ?? d.kg;
    await db.pickupDeclaration.create({
      data: {
        bakeryId: u.bakeryId!, date, category: d.category ?? "PAIN", estimatedQty: qty, unit: d.unit ?? "KG", estimatedKg: d.kg,
        mode: d.mode ?? "DON", unitPriceCents: d.price ?? null, totalPriceCents: d.price ? Math.round(qty * d.price) : null, createdById: u.id,
      },
    });
  }
}

async function generate(page: import("@playwright/test").Page) {
  await login(page, "admin@miette.test");
  await page.goto("/admin/tournees");
  await page.getByRole("button", { name: /Générer la tournée|Recalculer la tournée/ }).click();
  await expect(page.getByText(/tournée\(s\) calculée\(s\)|Aucune déclaration à collecter/)).toBeVisible();
}

test("100 kg déclarés : deux rotations de 80 kg maximum, validation du plan, aucune rotation surchargée", async ({ page }) => {
  await resetDay([
    { email: EMAILS[0], kg: 30 },
    { email: EMAILS[1], kg: 25 },
    { email: EMAILS[2], kg: 25 },
    { email: EMAILS[3], kg: 20 },
  ]);
  await generate(page);
  await expect(page.getByText(/100 kg estimés/)).toBeVisible();
  await expect(page.getByText(/retour au dépôt entre deux rotations/)).toBeVisible();

  const route = await db.route.findFirstOrThrow({ where: { date: await today() }, include: { stops: true } });
  const trips = new Map<number, number>();
  for (const s of route.stops) trips.set(s.trip, (trips.get(s.trip) ?? 0) + s.estimatedKg);
  expect(trips.size).toBe(2);
  for (const kg of trips.values()) expect(kg).toBeLessThanOrEqual(80);
  expect([...trips.values()].reduce((a, b) => a + b, 0)).toBe(100);

  await page.getByRole("button", { name: "Valider le plan" }).click();
  await expect(page.getByText(/Plan validé le/)).toBeVisible();

  // Collecteur : la rupture de charge est visible, la place restante aussi
  await page.context().clearCookies();
  await login(page, "collecteur@miette.test");
  await expect(page.getByText(/Retour au dépôt : déchargez/)).toBeVisible();
  await expect(page.getByText(/Place restante dans le véhicule/)).toBeVisible();
  await expect(page.getByText(/pas un itinéraire routier confirmé/)).toBeVisible();
});

test("un arrêt plus lourd que le vélo est reporté ; la validation est bloquée tant qu'il n'est pas traité", async ({ page }) => {
  await resetDay([{ email: EMAILS[0], kg: 100 }, { email: EMAILS[1], kg: 10 }]);
  await generate(page);
  await expect(page.getByText(/reporté\(s\) faute de capacité/)).toBeVisible();
  await page.getByRole("button", { name: "Valider le plan" }).click();
  await expect(page.getByText(/Plan non validable/)).toBeVisible();
  await page.getByRole("button", { name: "Annuler cet arrêt" }).click();
  await expect(page.getByText(/motif : Annulé par l.administration/)).toBeVisible();
  await page.getByRole("button", { name: "Valider le plan" }).click();
  await expect(page.getByText(/Plan validé le/)).toBeVisible();
  const audit = await db.auditLog.findMany({ where: { action: { in: ["ARRET_ANNULE", "TOURNEE_VALIDEE"] } } });
  expect(audit.length).toBeGreaterThanOrEqual(2);
});

test("collecte partielle d'une vente à la pièce : montant dû sur les pièces prises, écart d'espèces motivé, rejeu sans doublon", async ({ page }) => {
  await resetDay([
    { email: EMAILS[1], kg: 3, mode: "VENTE", unit: "PIECES", qty: 20, price: 90, category: "VIENNOISERIE" }, // 18,00 € déclarés
    { email: EMAILS[0], kg: 10 },
  ]);
  await generate(page);
  await page.context().clearCookies();
  await login(page, "collecteur@miette.test");
  const stop = await db.pickupStop.findFirstOrThrow({ where: { route: { date: await today() }, bakery: { email: { not: null } }, estimatedKg: 3 } });
  await page.goto(`/collecteur/arret/${stop.id}`);

  await page.getByRole("radio", { name: "Collecte partielle" }).click();
  await page.getByLabel("Motif (obligatoire)").selectOption("QUANTITE_DIFFERENTE");
  await page.locator("#w-VIENNOISERIE").fill("1,5");
  await page.getByLabel("Pièces prises (Viennoiserie)").fill("12");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await expect(page.getByText(/Dû sur les quantités prises : 10,80/)).toBeVisible();

  // Écart d'espèces sans explication : refusé
  await page.getByLabel("Espèces effectivement remises (€)").fill("10");
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText(/expliquez l.écart dans la note/)).toBeVisible();
  await page.getByLabel("Note (facultatif)").fill("Pas de monnaie, 0,80 € remis demain");
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText("Enlèvement enregistré.")).toBeVisible();

  const saved = await db.pickupStop.findUniqueOrThrow({ where: { id: stop.id }, include: { collections: true } });
  expect(saved.status).toBe("PARTIEL");
  expect(saved.cashDueCents).toBe(1080);
  expect(saved.cashReceivedCents).toBe(1000);
  expect(saved.collections).toHaveLength(1);
  expect(saved.collections[0].piecesTaken).toBe(12);

  // Rejeu exact de la même saisie (même clientId) : aucun doublon, aucune écriture d'audit en plus
  const auditBefore = await db.auditLog.count();
  const payload = {
    clientId: saved.clientId, status: "PARTIEL", reason: "QUANTITE_DIFFERENTE", weights: [{ category: "VIENNOISERIE", kg: 1.5, pieces: 12 }],
    visualCheckOk: true, cashReceivedCents: 1000, notes: "Pas de monnaie, 0,80 € remis demain", collectedAt: new Date().toISOString(),
  };
  const res = await page.request.post(`/api/collecteur/arrets/${stop.id}`, { multipart: { payload: JSON.stringify(payload) } });
  expect(res.status()).toBe(200);
  expect((await res.json()).duplicate).toBe(true);
  expect(await db.collection.count({ where: { stopId: stop.id } })).toBe(1);
  expect(await db.auditLog.count()).toBe(auditBefore);
});

test("une pesée au-delà de la place restante est refusée par le serveur", async ({ page }) => {
  await resetDay([{ email: EMAILS[0], kg: 70 }]);
  await generate(page);
  await page.context().clearCookies();
  await login(page, "collecteur@miette.test");
  const stop = await db.pickupStop.findFirstOrThrow({ where: { route: { date: await today() } } });
  const res = await page.request.post(`/api/collecteur/arrets/${stop.id}`, {
    multipart: { payload: JSON.stringify({ clientId: "test-capacite-0001", status: "COLLECTE", weights: [{ category: "PAIN", kg: 95 }], visualCheckOk: true, collectedAt: new Date().toISOString() }) },
  });
  expect(res.status()).toBe(409);
  expect((await res.json()).error).toMatch(/Place insuffisante/);
  expect(await db.collection.count({ where: { stopId: stop.id } })).toBe(0);
});

test.describe("secours (poste administrateur)", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

test("procédure de secours : plan imprimable, ressaisie par l'admin tracée à son nom", async ({ page }) => {
  await resetDay([{ email: EMAILS[0], kg: 12 }, { email: EMAILS[1], kg: 8 }]);
  await generate(page);
  await page.goto("/admin/secours");
  await expect(page.getByRole("heading", { name: /Plan de secours/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimer" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: "Au Fournil de la Roquette" });
  await expect(row.getByText("52 rue de la Roquette")).toBeVisible();
  await row.getByRole("link", { name: "Saisir" }).click();
  await page.getByRole("radio", { name: "Collecté" }).click();
  await page.locator("input[id^=w-]").first().fill("11,5");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await page.getByRole("button", { name: "Valider l'arrêt" }).click();
  await expect(page.getByText("Enlèvement enregistré.")).toBeVisible();
  const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@miette.test" } });
  const log = await db.auditLog.findFirstOrThrow({ where: { action: "ENLEVEMENT" }, orderBy: { id: "desc" } });
  expect(log.actorId).toBe(admin.id); // la saisie de secours est tracée au nom de l'administrateur
  // Le collecteur n'a pas accès à cette page d'administration
  await page.context().clearCookies();
  await login(page, "collecteur@miette.test");
  await page.goto("/admin/secours");
  await expect(page).toHaveURL(/\/collecteur/);
});
});
