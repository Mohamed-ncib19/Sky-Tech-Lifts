import { defineConfig } from "@playwright/test";
import { config } from "dotenv";

const testEnv = config({ path: ".env.test", quiet: true }).parsed ?? {};
const PORT = 3100;

// End-to-end tests drive the real application in a browser, against the test database.
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  // The dev server compiles each page and each form action on first use. On a
  // busy machine that first use has taken more than 20 seconds.
  expect: { timeout: 45_000 },
  timeout: 150_000,
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "msedge",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    env: { ...testEnv, NEXT_DIST_DIR: ".next-e2e" },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
