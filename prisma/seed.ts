// Run with: pnpm db:seed
// Brings roles and permissions up to date and, on an empty installation, creates
// the first Super Admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD / SEED_ADMIN_NAME.
import "dotenv/config";
import { prisma } from "../src/server/db";
import { syncAccessControl } from "../src/server/services/access-control";
import { ensureFirstSuperAdmin } from "../src/server/services/bootstrap";

async function main() {
  await syncAccessControl(prisma);
  console.log("Roles and permissions are up to date.");

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: no Super Admin created.");
    return;
  }
  const { created } = await ensureFirstSuperAdmin(prisma, {
    email,
    password,
    fullName: process.env.SEED_ADMIN_NAME ?? "Super Admin",
  });
  console.log(created ? `Super Admin ${email} created. The password must be changed at first sign-in.` : "A Super Admin already exists: nothing created.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
