import { expect, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { LEGAL_VERSION } from "../lib/legal";
import { parisDay, parisTime } from "../lib/domain/time";
import { db, login } from "./helpers";

export const PICKER_PASSWORD = "client-panier-test-2026";
/** Alphabet des codes de retrait à 4 caractères (sans O/0, I/L/1, S, 8, Z) */
export const CODE_4 = /^[ABCDEFGHJKMNPQRTUVWXY2-79]{4}$/;

/** Compte client (retrait libre) prêt à se connecter ; renvoie son e-mail */
export async function createPicker(prefix: string): Promise<string> {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@paniers.loopain.test`;
  await db.user.create({
    data: { email, name: `Client ${prefix}`, role: "PICKER", passwordHash: await bcrypt.hash(PICKER_PASSWORD, 10), termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() },
  });
  return email;
}

export const loginPicker = (page: Page, email: string) => login(page, email, PICKER_PASSWORD);

/** Panier créé directement en base (créneau ouvert), pour préparer un scénario */
export async function seedBasket(bakeryEmail: string, title: string, extra: Record<string, unknown> = {}) {
  const user = await db.user.findUniqueOrThrow({ where: { email: bakeryEmail } });
  return db.basket.create({
    data: {
      bakeryId: user.bakeryId!, title, contents: "Pain : 2 kg", quantity: "2 kg de pain", priceCents: 350,
      pickupStart: new Date(Date.now() - 10 * 60_000), pickupEnd: new Date(Date.now() + 2 * 3_600_000), ...extra,
    },
  });
}

/** Publie un panier par l'écran « Ce soir » (pain ajouté, créneau ouvert maintenant) */
export async function publishViaUi(page: Page, opts: { title: string; price?: string; note?: string }) {
  await page.goto("/boulangerie/paniers");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Plus de Pain" }).click();
  await expect(page.getByRole("button", { name: "Ajouté" })).toBeVisible();
  await page.getByLabel("Nom du panier (facultatif)").fill(opts.title);
  if (opts.note) await page.getByLabel(/Informations utiles au retrait/).fill(opts.note);
  if (opts.price) {
    await page.getByRole("radio", { name: "Vente" }).click();
    await page.getByLabel("Prix du panier en euros").fill(opts.price);
  }
  await page.getByRole("radio", { name: "Aujourd’hui" }).click();
  const today = parisDay(new Date());
  const startAt = new Date(Date.now() - 60_000);
  const endAt = new Date(Date.now() + 3_600_000);
  await page.getByLabel("Début du retrait").fill(parisDay(startAt) === today ? parisTime(startAt) : "00:00");
  await page.getByLabel("Fin du retrait").fill(parisDay(endAt) === today ? parisTime(endAt) : "23:59");
  await page.getByRole("button", { name: "Publier le panier" }).click();
  await expect(page.getByText("Panier publié.")).toBeVisible();
}

export const basketItem = (page: Page, title: string) => page.locator("#mes-paniers ~ ul > li").filter({ hasText: title });
