import { defineConfig, devices } from "@playwright/test";

/**
 * Les tests e2e tournent sur une base dédiée (miette_test par défaut), réinitialisée
 * par le seed avant chaque exécution, pour ne pas toucher aux données de démo.
 */
const E2E_DB =
  process.env.E2E_DATABASE_URL ?? "postgresql://miette:miette@localhost:5432/miette_test?schema=public";
const PORT = 3100;

process.env.DATABASE_URL = E2E_DB;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  globalSetup: "./e2e/global-setup.ts",
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "off",
  },
  projects: [
    {
      // Téléphone (Android) : le parcours terrain
      name: "chromium",
      use: {
        ...devices["Pixel 7"],
        // Caméra simulée : le navigateur de test fournit une image synthétique sans demander à personne
        launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
        permissions: ["camera"],
      },
    },
    // iPhone (WebKit) : parcours critiques. Activé en CI (E2E_WEBKIT=1) ; WebKit n'est pas installé partout.
    ...(process.env.E2E_WEBKIT === "1"
      ? [
          {
            name: "webkit-iphone",
            use: { ...devices["iPhone 13"] },
            testMatch: /parcours-critiques\.spec\.ts/,
          },
        ]
      : []),
  ],
  webServer: {
    command: `pnpm exec next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://localhost:${PORT}/connexion`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: E2E_DB, AUTH_URL: `http://localhost:${PORT}`, APP_URL: `http://localhost:${PORT}`, CRON_SECRET: "secret-cron-e2e", RESEND_API_KEY: "re_test_mock", RESEND_API_URL: "http://localhost:3199", EMAIL_FROM: "Loopain <no-reply@mail.loopain.test>", EMAIL_REPLY_TO: "contact@loopain.test", RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.from("secret-de-test-webhook").toString("base64"), WEATHER_PROVIDER: "off", BASKETS_ENABLED: process.env.E2E_BASKETS === "1" ? "true" : "", FORECAST_ENABLED: process.env.E2E_FORECAST === "1" ? "true" : "" },
  },
});
