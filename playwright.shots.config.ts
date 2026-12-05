import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// `pnpm shots`: captures the main screens with demo data, on a desktop and on a
// phone, into the folder named by SHOTS_DIR (default .shots). Not a test suite.
export default defineConfig({
  ...base,
  testDir: "tests/shots",
  testMatch: "**/*.shots.ts",
  globalSetup: "./tests/shots/global-setup.ts",
});
