import type { NextConfig } from "next";

// Cache Components and partial prefetching are deliberately off. Every screen in this
// application depends on who is signed in and what they are allowed to see, and a
// deactivated account or a changed permission must take effect on the very next request.
// All routes therefore render per request (docs/ARCHITECTURE.md §12).
// NEXT_DIST_DIR lets the end-to-end tests run their own server next to a developer's
// `pnpm dev`: each build folder holds its own lock.
const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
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
