// Prepares the test database for the end-to-end run: schema up to date, empty,
// default roles, and one Super Admin to start from.
import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });

async function main() {
  const { resetDb, seedAccessControl } = await import("../tests/helpers/db");
  const { createUser } = await import("../tests/helpers/factories");
  const { prisma } = await import("../src/server/db");
  await resetDb();
  await seedAccessControl();
  await createUser({ roles: ["super_admin"], email: "owner@e2e.test" });
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
