import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // A module is used through its public interface only. The full set of module
  // rules is checked by tests/unit/module-boundaries.test.ts.
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*/*", "!@/modules/identity/session"],
              message: "Import a module through its public interface (@/modules/<name>). See src/modules/registry.ts.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build folder of the browser tests, and files written by `pnpm theme:build`.
    ".next-e2e/**",
    "src/themes/*/elev.*",
    "src/themes/**/*.doc.mjs",
  ]),
]);

export default eslintConfig;
