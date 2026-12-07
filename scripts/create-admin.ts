// Creates one more Super Admin when nobody can sign in to create it from the
// application (for example a locked first account). Run where the database is
// reachable:  ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_NAME=… pnpm exec tsx scripts/create-admin.ts
// Safe at every start: without ADMIN_EMAIL, or when the account exists, it does nothing.
// The password must be changed at first sign-in. The creation is audited.
import "dotenv/config";
import { passwordSchema } from "../src/modules/identity/accounts";
import { hashPassword } from "../src/modules/identity/password";
import { writeAudit } from "../src/server/audit";
import { prisma } from "../src/server/db";

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email) return;
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    console.log(`Account ${email} exists already: nothing created.`);
    return;
  }
  const password = passwordSchema.parse(process.env.ADMIN_PASSWORD ?? "");
  const fullName = process.env.ADMIN_NAME ?? "Administrator";
  if (!email.includes("@")) throw new Error("ADMIN_EMAIL is not an email address.");
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUniqueOrThrow({ where: { key: "super_admin" } });
    const user = await tx.user.create({ data: { email, userType: "internal", status: "active", passwordHash, mustChangePassword: true } });
    await tx.employeeProfile.create({ data: { userId: user.id, fullName } });
    await tx.userRoleAssignment.create({ data: { userId: user.id, roleId: role.id } });
    await writeAudit(tx, { actorId: null, action: "account.bootstrap", entityType: "user", entityId: user.id });
  });
  console.log(`Super Admin ${email} created. The password must be changed at first sign-in.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
