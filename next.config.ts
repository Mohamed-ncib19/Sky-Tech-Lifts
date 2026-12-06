import type { NextConfig } from "next";

// Cache Components and partial prefetching are deliberately off. Every screen in this
// application depends on who is signed in and what they are allowed to see, and a
// deactivated account or a changed permission must take effect on the very next request.
// All routes therefore render per request (docs/ARCHITECTURE.md §12).
// NEXT_DIST_DIR lets the end-to-end tests run their own server next to a developer's
// `pnpm dev`: each build folder holds its own lock.
const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // With several copies of the application, or a release rolled out copy by
  // copy, a browser holding the previous version reloads instead of failing.
  deploymentId: process.env.DEPLOYMENT_VERSION || undefined,
  // Photos are posted with their form: a progress update carries up to 5, a
  // final completion up to 20 (its form refuses more than 90 MB in total). The
  // files module still caps every file at 15 MB and checks its type.
  experimental: { serverActions: { bodySizeLimit: "100mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
