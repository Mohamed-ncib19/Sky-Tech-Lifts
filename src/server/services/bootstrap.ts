import type { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/server/auth/password";
import { ValidationError } from "@/server/errors";
import { passwordSchema } from "./accounts";
import { writeAudit } from "./audit";

// Creates the very first Super Admin on an empty installation. Every later
// account is created by an administrator through the application.
export async function ensureFirstSuperAdmin(
  db: PrismaClient,
  input: { email: string; password: string; fullName: string },
): Promise<{ created: boolean }> {
  const existing = await db.userRoleAssignment.count({ where: { revokedAt: null, role: { key: "super_admin" } } });
  if (existing > 0) return { created: false };

  const password = passwordSchema.safeParse(input.password);
  if (!password.success) throw new ValidationError("invalid_input", password.error.issues[0].message);
  const passwordHash = await hashPassword(password.data);

  await db.$transaction(async (tx) => {
    const role = await tx.role.findUniqueOrThrow({ where: { key: "super_admin" } });
    const user = await tx.user.create({
      data: {
        email: input.email.trim().toLowerCase(),
        userType: "internal",
        status: "active",
        passwordHash,
        mustChangePassword: true,
      },
    });
    await tx.employeeProfile.create({ data: { userId: user.id, fullName: input.fullName } });
    await tx.userRoleAssignment.create({ data: { userId: user.id, roleId: role.id } });
    await writeAudit(tx, { actorId: null, action: "account.bootstrap", entityType: "user", entityId: user.id });
  });
  return { created: true };
}
