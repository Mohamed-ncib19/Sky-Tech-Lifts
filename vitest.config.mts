import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: path("./src/") },
      // "server-only" throws outside a React server build; tests run in plain Node.
      { find: /^server-only$/, replacement: path("./tests/helpers/empty.ts") },
    ],
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          // Unit tests never query the database, but importing a module's public
          // interface loads the database client, which needs an address to exist.
          setupFiles: ["tests/helpers/env.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          fileParallelism: false,
          globalSetup: ["tests/helpers/global-setup.ts"],
          setupFiles: ["tests/helpers/env.ts"],
        },
      },
    ],
  },
});
