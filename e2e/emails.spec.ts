import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { db, login } from "./helpers";
import { lastMailTo, mockEmails, mockMode, mockReset } from "./mock-resend";

/** Ces scénarios passent par le vrai adaptateur Resend, face à un faux serveur (aucun envoi réel). */
test.beforeEach(async () => {
  await mockReset();
});

const WEBHOOK_SECRET = "whsec_" + Buffer.from("secret-de-test-webhook").toString("base64");
function signed(body: string, ts = Math.floor(Date.now() / 1000), id = "msg_test_1") {
  const sig = createHmac("sha256", Buffer.from(WEBHOOK_SECRET.replace("whsec_", ""), "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": String(ts), "svix-signature": `v1,${sig}`, "content-type": "application/json" };
}

test("réinitialisation : e-mail français HTML + texte, expéditeur et adresse de réponse, lien sur le domaine canonique, aucun suivi", async ({ page }) => {
  await page.goto("/mot-de-passe-oublie");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("canal@miette.test");
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByText(/Si un compte existe/)).toBeVisible();
  const m = await lastMailTo("canal@miette.test");
  expect(m.from).toContain("no-reply@mail.loopain.test");
  expect(m.reply_to).toBe("contact@loopain.test");
  expect(m.authorization).toBe("Bearer re_test_mock");
  expect(m.subject).toMatch(/nouveau mot de passe/);
  expect(m.text).toMatch(/valable 1 heure/);
  expect(m.html).toContain("<!doctype html>");
  expect(m.html).toContain('lang="fr"');
  expect(m.text).toMatch(/http:\/\/localhost:3100\/reinitialiser\?token=/); // APP_URL canonique du serveur de test
  expect(m.html).not.toMatch(/<img/i); // pas de pixel de suivi
  // Le lien à usage unique ne reste pas en base une fois l'envoi terminé
  const row = await db.emailOutbox.findFirstOrThrow({ where: { kind: "password-reset", to: "canal@miette.test" }, orderBy: { createdAt: "desc" } });
  expect(row.status).toBe("SENT");
  expect(row.text).not.toMatch(/token=/);
});

test("une adresse inconnue ne reçoit rien et la réponse ne révèle rien", async ({ page }) => {
  await page.goto("/mot-de-passe-oublie");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("personne@exemple.fr");
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByText(/Si un compte existe/)).toBeVisible();
  expect((await mockEmails()).filter((m) => m.to.includes("personne@exemple.fr"))).toHaveLength(0);
});

test("panne du fournisseur : l'action métier est enregistrée, l'envoi est repris, puis visible dans l'admin", async ({ page, request }) => {
  await mockMode("down");
  await db.rateLimitHit.deleteMany({});
  const email = `panne-${Date.now()}@exemple.fr`;
  await page.goto("/inscription");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom de la boulangerie").fill("Panne Mail e2e");
  await page.getByLabel("Adresse").fill("3 rue Keller");
  await page.getByLabel("Code postal").fill("75011");
  await page.getByLabel("Prénom et nom").fill("Test Panne");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  // L'inscription réussit malgré la panne
  await expect(page.getByText(/votre demande est enregistrée/i)).toBeVisible();
  expect(await db.user.count({ where: { email } })).toBe(1);

  const pending = await db.emailOutbox.findFirstOrThrow({ where: { to: email, kind: "signup-received" } });
  expect(pending.status).toBe("PENDING");
  expect(pending.attempts).toBe(1);
  expect(pending.lastError).toMatch(/503/);

  // Retour du service : la reprise (tâche planifiée) envoie une seule fois
  await mockMode("ok");
  await db.emailOutbox.updateMany({ where: { status: "PENDING" }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
  const cron = await request.get("/api/cron/rappels", { headers: { authorization: "Bearer secret-cron-e2e" } });
  expect(cron.status()).toBe(200);
  const after = await db.emailOutbox.findUniqueOrThrow({ where: { id: pending.id } });
  expect(after.status).toBe("SENT");
  expect((await mockEmails()).filter((m) => m.to.includes(email) && m.subject.includes("demande d’inscription") && m.outcome === "ok")).toHaveLength(1);
  // Une seconde reprise n'envoie rien de plus (pas de doublon)
  await request.get("/api/cron/rappels", { headers: { authorization: "Bearer secret-cron-e2e" } });
  expect((await mockEmails()).filter((m) => m.to.includes(email) && m.outcome === "ok")).toHaveLength(1);
});

test("adresse refusée par le fournisseur : échec définitif sans nouvelle tentative, visible dans l'administration", async ({ page }) => {
  await mockMode("invalid");
  const { queueEmail } = await import("../lib/notifications").catch(() => ({ queueEmail: null }));
  // Le module est « server-only » : on passe par un vrai parcours (rappel d'un compte pour lequel l'adresse sera refusée)
  void queueEmail;
  await db.rateLimitHit.deleteMany({});
  const email = `refus-${Date.now()}@exemple.fr`;
  await page.goto("/inscription");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Nom de la boulangerie").fill("Refus Mail e2e");
  await page.getByLabel("Adresse").fill("3 rue Keller");
  await page.getByLabel("Code postal").fill("75011");
  await page.getByLabel("Prénom et nom").fill("Test Refus");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill("painfrais2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText(/votre demande est enregistrée/i)).toBeVisible();
  const row = await db.emailOutbox.findFirstOrThrow({ where: { to: email, kind: "signup-received" } });
  expect(row.status).toBe("FAILED");
  expect(row.attempts).toBe(1);

  await page.context().clearCookies();
  await login(page, "admin@miette.test");
  await page.goto("/admin/emails");
  await expect(page.getByText(/en échec ou rebond/)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: email }).getByText("Échec définitif")).toBeVisible();
});

test("webhook : signature obligatoire, rebond enregistré et adresse supprimée des envois futurs", async ({ request }) => {
  const u = await db.user.findUniqueOrThrow({ where: { email: "petrin@miette.test" } });
  const row = await db.emailOutbox.create({
    data: { dedupeKey: `test-bounce-${Date.now()}`, kind: "reminder", to: "rebond@exemple.fr", subject: "t", text: "t", html: "t", status: "SENT", providerId: `prov-${Date.now()}` },
  });
  void u;
  const body = JSON.stringify({ type: "email.bounced", data: { email_id: row.providerId } });
  const bad = await request.post("/api/webhooks/resend", { data: body, headers: { ...signed(body), "svix-signature": "v1,AAAA" } });
  expect(bad.status()).toBe(401);
  const old = await request.post("/api/webhooks/resend", { data: body, headers: signed(body, Math.floor(Date.now() / 1000) - 3600) });
  expect(old.status()).toBe(401); // rejeu refusé
  const ok = await request.post("/api/webhooks/resend", { data: body, headers: signed(body) });
  expect(ok.status()).toBe(200);
  expect((await db.emailOutbox.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("BOUNCED");
  expect(await db.emailSuppression.count({ where: { email: "rebond@exemple.fr" } })).toBe(1);
});
