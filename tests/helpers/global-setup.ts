// Runs once before the integration project: bring the test database schema up to date.
import { spawnSync } from "node:child_process";
import { config } from "dotenv";

export default function setup() {
  const env = config({ path: ".env.test", override: true, quiet: true }).parsed ?? {};
  const result = spawnSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, ...env },
    encoding: "utf8",
    shell: true,
  });
  if (result.status !== 0) {
    throw new Error(`prisma migrate deploy failed on the test database:\n${result.stdout}\n${result.stderr}`);
  }
}
