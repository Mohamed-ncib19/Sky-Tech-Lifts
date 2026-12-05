import { execSync } from "node:child_process";
import { config } from "dotenv";

export default function globalSetup() {
  const env = { ...process.env, ...config({ path: ".env.test", override: true, quiet: true }).parsed };
  execSync("pnpm exec prisma migrate deploy", { env, stdio: "pipe" });
  execSync("pnpm exec tsx scripts/e2e-seed.ts", { env, stdio: "inherit" });
}
