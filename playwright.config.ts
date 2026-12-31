import { defineConfig } from "@playwright/test";

// Uses its own database, which is wiped at the start of every run.
const db = process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5544/carecircle_test";
process.env.TEST_DATABASE_URL = db;
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  timeout: 45_000,
  workers: 3,
  fullyParallel: true,
  use: {
    baseURL: "http://localhost:3200", viewport: { width: 390, height: 844 }, timezoneId: "America/Los_Angeles",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: "npx next start -p 3200", url: "http://localhost:3200/login",
    env: { DATABASE_URL: db, APP_URL: "http://localhost:3200", STRIPE_SECRET_KEY: "sk_test_placeholder", STRIPE_WEBHOOK_SECRET: "whsec_test", RESEND_API_KEY: "re_test", EMAIL_FROM: "TendTogether <test@example.com>", EMAIL_API_URL: "http://localhost:3201",
      STATS_PASSWORD: "stats-password-1", OPERATOR_NAME: "Test Operator", SUPPORT_EMAIL: "help@example.com", APPLE_TEAM_ID: "TEAM123456", IOS_BUNDLE_ID: "com.example.test", APNS_KEY_ID: "K", APNS_KEY: "unused", APNS_HOST: "http://localhost:3299" },
  },
});
