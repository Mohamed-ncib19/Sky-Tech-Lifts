import type { RoleKey } from "@/domain/permissions";
import { hashPassword } from "@/server/auth/password";
import { prisma } from "@/server/db";
import { loadAccessContext } from "@/server/policy/context";

export const TEST_PASSWORD = "Test-password-123";

let cachedHash: Promise<string> | undefined;
function testPasswordHash() {
  return (cachedHash ??= hashPassword(TEST_PASSWORD));
}

let sequence = 0;

// Inserts an actor directly. Used to bootstrap test users; the behaviour under
// test always goes through the services.
export async function createUser(options: {
  roles: RoleKey[];
  email?: string;
  username?: string;
  status?: "active" | "invited" | "deactivated";
  mustChangePassword?: boolean;
}) {
  sequence += 1;
  const status = options.status ?? "active";
  const user = await prisma.user.create({
    data: {
      email: options.email ?? `user${sequence}@example.test`,
      username: options.username,
      userType: options.roles.includes("client") ? "client" : "internal",
      status,
      passwordHash: status === "invited" ? null : await testPasswordHash(),
      mustChangePassword: options.mustChangePassword ?? false,
    },
  });
  if (user.userType === "internal") {
    await prisma.employeeProfile.create({ data: { userId: user.id, fullName: `Test User ${sequence}` } });
  }
  const roles = await prisma.role.findMany({ where: { key: { in: options.roles } } });
  await prisma.userRoleAssignment.createMany({ data: roles.map((role) => ({ userId: user.id, roleId: role.id })) });
  return user;
}

export async function contextFor(userId: string) {
  const ctx = await loadAccessContext(prisma, userId);
  if (!ctx) throw new Error(`No access context for user ${userId}`);
  return ctx;
}

export async function actor(role: RoleKey) {
  const user = await createUser({ roles: [role] });
  return { user, ctx: await contextFor(user.id) };
}
