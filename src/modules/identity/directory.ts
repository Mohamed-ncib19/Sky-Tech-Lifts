import { ROLES, type PermissionKey, type RoleKey } from "@/domain/permissions";
import type { Specialty } from "@/domain/services";
import { prisma, type Tx } from "@/server/db";
import { can, type AccessContext } from "@/server/policy/can";

// Questions other modules ask about people, answered without handing out the tables.

// Active users whose roles grant the permission (who to notify, who may be assigned).
export async function listActiveUserIdsWithPermission(tx: Tx, permission: PermissionKey): Promise<string[]> {
  const holders = await tx.user.findMany({
    where: {
      status: "active",
      roleAssignments: {
        some: { revokedAt: null, role: { permissions: { some: { permission: { key: permission } } } } },
      },
    },
    select: { id: true },
  });
  return holders.map((holder) => holder.id);
}

// Active employees who hold the role (the chiefs of one kind of work).
export async function listActiveUserIdsWithRole(tx: Tx, role: RoleKey): Promise<string[]> {
  const holders = await tx.user.findMany({
    where: { status: "active", userType: "internal", roleAssignments: { some: { revokedAt: null, role: { key: role } } } },
    select: { id: true },
  });
  return holders.map((holder) => holder.id);
}

// Employee accounts by status, or null when the caller may not manage accounts.
export async function getEmployeeFigures(ctx: AccessContext) {
  if (!can(ctx, "account.manage_employees") && !can(ctx, "account.manage_admins")) return null;
  const rows = await prisma.user.groupBy({ by: ["status"], where: { userType: "internal" }, _count: true });
  const count = (status: string) => rows.find((row) => row.status === status)?._count ?? 0;
  return { active: count("active"), invited: count("invited"), deactivated: count("deactivated") };
}

const profile = { select: { fullName: true, jobTitle: true } } as const;

// An active employee who can be given work, or null (deactivated, invited or client accounts).
export async function findAssignableUser(tx: Tx, userId: string) {
  const user = await tx.user.findFirst({
    where: { id: userId, status: "active", userType: "internal" },
    select: { id: true, employeeProfile: profile },
  });
  return user ? { id: user.id, fullName: user.employeeProfile?.fullName ?? "Unknown" } : null;
}

// Every active employee, for a "who" picker. The calling module decides who may open the picker.
export async function listAssignableUsers() {
  const users = await prisma.user.findMany({
    where: { status: "active", userType: "internal" },
    select: {
      id: true,
      employeeProfile: profile,
      roleAssignments: { where: { revokedAt: null }, select: { role: { select: { key: true } } } },
    },
  });
  return users
    .map((user) => ({
      id: user.id,
      fullName: user.employeeProfile?.fullName ?? "Unknown",
      jobTitle: user.employeeProfile?.jobTitle ?? null,
      roles: user.roleAssignments.map((assignment) => ROLES[assignment.role.key as RoleKey] ?? assignment.role.key),
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

// The active montage project chiefs, with the trade each leads, for the
// project form. The calling module decides who may open that form.
export async function listProjectChiefs() {
  const users = await prisma.user.findMany({
    where: { status: "active", userType: "internal", roleAssignments: { some: { revokedAt: null, role: { key: "project_chief" } } } },
    select: { id: true, employeeProfile: { select: { fullName: true, specialty: true } } },
  });
  return users
    .map((user) => ({
      id: user.id,
      fullName: user.employeeProfile?.fullName ?? "Unknown",
      specialty: (user.employeeProfile?.specialty ?? null) as Specialty | null,
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}
