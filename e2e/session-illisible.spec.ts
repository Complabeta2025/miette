import { encode } from "next-auth/jwt";
import { expect, test, type APIResponse } from "@playwright/test";
import bcrypt from "bcryptjs";
import { db, login } from "./helpers";
import { LEGAL_VERSION } from "../lib/legal";

/**
 * Cookie de session JWT illisible (chiffré avec un ancien secret) : « no matching decryption secret ».
 * Le visiteur doit recevoir, dès la première visite, les en-têtes Set-Cookie qui expirent ce cookie et ses fragments.
 */
const COOKIE = "authjs.session-token";

/** Jeton valide pour Auth.js mais chiffré avec un autre secret que celui du serveur */
const staleToken = () => encode({ token: { sub: "ancien-utilisateur", role: "ADMIN", name: "Ancien" }, secret: "ancien-secret-de-test", salt: COOKIE, maxAge: 3600 });

const setCookies = (res: APIResponse) => res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value);
/** Un cookie est expiré par la réponse : valeur vide et date passée */
const expires = (res: APIResponse, name: string) => setCookies(res).some((c) => c.startsWith(`${name}=;`) && /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c));
const sessionCookies = async (page: import("@playwright/test").Page) => (await page.context().cookies()).filter((c) => c.name.startsWith(COOKIE));

test.describe("cookie de session illisible", () => {
  for (const path of ["/", "/connexion", "/inscription"]) {
    test(`${path} : les en-têtes d'expiration sont transmis au navigateur`, async ({ request }) => {
      const res = await request.get(path, { headers: { cookie: `${COOKIE}=${await staleToken()}` }, maxRedirects: 0 });
      expect([200, 307]).toContain(res.status());
      expect(expires(res, COOKIE), `Set-Cookie reçus : ${JSON.stringify(setCookies(res))}`).toBe(true);
      expect(setCookies(res).filter((c) => !c.startsWith(COOKIE)), "seule l'expiration du cookie de session est envoyée").toEqual([]);
    });
  }

  test("les fragments du cookie (session-token.0, .1) sont expirés avec lui", async ({ request }) => {
    const token = await staleToken();
    const half = Math.floor(token.length / 2);
    const res = await request.get("/connexion", { headers: { cookie: `${COOKIE}.0=${token.slice(0, half)}; ${COOKIE}.1=${token.slice(half)}` }, maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(expires(res, `${COOKIE}.0`) && expires(res, `${COOKIE}.1`), `Set-Cookie reçus : ${JSON.stringify(setCookies(res))}`).toBe(true);
  });

  test("zone protégée : redirection vers la connexion et cookie expiré, sans boucle", async ({ request }) => {
    const res = await request.get("/boulangerie", { headers: { cookie: `${COOKIE}=${await staleToken()}` }, maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers()["location"], "http://x").pathname).toBe("/connexion");
    expect(expires(res, COOKIE)).toBe(true);
  });

  test("une seule visite suffit : le cookie disparaît du navigateur, la connexion fonctionne ensuite", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: COOKIE, value: await staleToken(), url: baseURL! }]);
    expect(await sessionCookies(page)).toHaveLength(1);
    const res = await page.goto("/connexion");
    expect(res!.status()).toBe(200);
    expect(await sessionCookies(page)).toHaveLength(0); // première visite
    expect((await page.reload())!.status()).toBe(200);
    expect(await sessionCookies(page)).toHaveLength(0);
    await login(page, "roquette@miette.test");
    await expect(page).toHaveURL(/\/boulangerie/);
    expect((await sessionCookies(page)).length).toBeGreaterThan(0);
  });

  test("connexion tentée avec un cookie illisible apparu après le chargement de la page : la nouvelle session n'est pas écrasée", async ({ page, context, baseURL }) => {
    await page.goto("/connexion");
    await page.waitForLoadState("networkidle");
    await context.addCookies([{ name: COOKIE, value: await staleToken(), url: baseURL! }]);
    await login(page, "roquette@miette.test");
    await expect(page).toHaveURL(/\/boulangerie/);
    await page.reload();
    await expect(page).toHaveURL(/\/boulangerie/); // la session est bien celle du nouveau compte, toujours active
  });
});

test.describe("sessions valides et comptes refusés", () => {
  test("visiteur sans cookie : les pages publiques n'ajoutent aucun cookie (comportement inchangé)", async ({ request }) => {
    for (const path of ["/", "/connexion", "/inscription", "/cgu"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(setCookies(res), path).toEqual([]);
    }
  });

  test("une session valide reste active sur les pages publiques (aucune expiration, redirection vers l'espace)", async ({ page }) => {
    await login(page, "roquette@miette.test");
    const before = await sessionCookies(page);
    expect(before.length).toBeGreaterThan(0);
    await page.goto("/connexion");
    await expect(page).toHaveURL(/\/boulangerie/);
    const res = await page.request.get("/connexion", { maxRedirects: 0 });
    expect(expires(res, COOKIE)).toBe(false);
    expect(setCookies(res).filter((c) => c.startsWith(COOKIE)), "aucune réécriture du cookie de session par une page publique").toEqual([]);
    await page.goto("/");
    await expect(page).toHaveURL(/\/boulangerie/);
    expect((await sessionCookies(page)).length).toBeGreaterThan(0);
  });

  for (const how of ["supprimé", "désactivé"] as const) {
    const slug = how === "supprimé" ? "supprime" : "desactive";
    test(`compte ${how} pendant la session : refusé, retour propre à la connexion, sans boucle`, async ({ page }) => {
      const email = `${slug}-${Date.now()}@miette.test`;
      const bakery = await db.bakery.findFirstOrThrow({ where: { name: "Le Pain d'Aligre" } });
      const user = await db.user.create({
        data: { email, name: "Jetable", role: "BAKERY", bakeryId: bakery.id, passwordHash: await bcrypt.hash("miette2026", 10), termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() },
      });
      await login(page, email);
      await expect(page).toHaveURL(/\/boulangerie/);
      if (how === "supprimé") await db.user.delete({ where: { id: user.id } });
      else await db.user.update({ where: { id: user.id }, data: { active: false } });
      await page.goto("/connexion"); // page publique : le compte est refusé et la session fermée
      await expect(page).toHaveURL(/\/connexion/);
      await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
      expect(await sessionCookies(page)).toHaveLength(0);
      await page.goto("/boulangerie");
      await expect(page).toHaveURL(/\/connexion/);
    });
  }
});
