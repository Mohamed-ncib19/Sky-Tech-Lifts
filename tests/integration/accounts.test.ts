import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import {
  activateUser,
  createEmployee,
  deactivateUser,
  getEmployee,
  listEmployees,
  resetCredentials,
  setUserRoles,
  updateEmployeeProfile,
} from "@/server/services/accounts";
import { login, resolveSession } from "@/server/services/auth";
import { TEST_PASSWORD, actor, contextFor, createUser } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const chiefInput = {
  email: "new.chief@example.test",
  fullName: "Nadia Chief",
  phone: "+216 20 000 000",
  jobTitle: "Project chief",
  roles: ["project_chief" as const],
  access: { kind: "password" as const, password: "Initial-password-1" },
};

describe("createEmployee", () => {
  it("lets an admin create a project chief who can log in with the initial password", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);
    expect((await login({ identifier: "new.chief@example.test", password: "Initial-password-1" })).ok).toBe(true);
  });

  it("forces a password change when the admin sets the initial password (CHF-03)", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);
    const result = await login({ identifier: "new.chief@example.test", password: "Initial-password-1" });
    expect(result.ok && result.mustChangePassword).toBe(true);
  });

  it("saves the personal and professional profile (CHF-04)", async () => {
    const admin = await actor("admin");
    const { user } = await createEmployee(admin.ctx, chiefInput);
    const profile = await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: user.id } });
    expect(profile).toMatchObject({ fullName: "Nadia Chief", phone: "+216 20 000 000", jobTitle: "Project chief" });
  });

  it("gives the new user the permissions of the chosen role", async () => {
    const admin = await actor("admin");
    const { user } = await createEmployee(admin.ctx, chiefInput);
    const ctx = await contextFor(user.id);
    expect(ctx.permissions.has("completion.submit")).toBe(true);
  });

  it("records who created the account", async () => {
    const admin = await actor("admin");
    const { user } = await createEmployee(admin.ctx, chiefInput);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).createdById).toBe(admin.user.id);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "user", entityId: user.id } });
    expect(audit.map((a) => [a.action, a.actorId])).toEqual([["account.created", admin.user.id]]);
  });

  it("stores the email in lower case", async () => {
    const admin = await actor("admin");
    const { user } = await createEmployee(admin.ctx, { ...chiefInput, email: "New.Chief@Example.TEST" });
    expect(user.email).toBe("new.chief@example.test");
  });

  it("creates an invited account without a password and returns a one-time invitation token", async () => {
    const admin = await actor("admin");
    const { user, invitationToken } = await createEmployee(admin.ctx, { ...chiefInput, access: { kind: "invitation" } });

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.status).toBe("invited");
    expect(stored.passwordHash).toBeNull();
    expect(invitationToken).toBeTruthy();

    const tokens = await prisma.accountToken.findMany({ where: { userId: user.id } });
    expect(tokens).toHaveLength(1);
    expect(tokens[0].tokenHash).not.toBe(invitationToken);
  });

  it("refuses a second account with the same email", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);
    await expect(createEmployee(admin.ctx, chiefInput)).rejects.toMatchObject({ code: "email_taken" });
  });

  it("refuses an initial password shorter than ten characters", async () => {
    const admin = await actor("admin");
    await expect(
      createEmployee(admin.ctx, { ...chiefInput, access: { kind: "password", password: "short" } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("refuses a project chief who tries to create an account, and creates nothing", async () => {
    const chief = await actor("project_chief");
    await expect(createEmployee(chief.ctx, chiefInput)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await prisma.user.count({ where: { email: "new.chief@example.test" } })).toBe(0);
  });

  it("refuses an admin who tries to create another admin", async () => {
    const admin = await actor("admin");
    await expect(createEmployee(admin.ctx, { ...chiefInput, roles: ["admin"] })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lets a super admin create an admin", async () => {
    const superAdmin = await actor("super_admin");
    const { user } = await createEmployee(superAdmin.ctx, { ...chiefInput, roles: ["admin"] });
    expect((await contextFor(user.id)).permissions.has("account.manage_employees")).toBe(true);
  });

  it("refuses the client role, which has its own account type", async () => {
    const admin = await actor("admin");
    await expect(createEmployee(admin.ctx, { ...chiefInput, roles: ["client"] })).rejects.toMatchObject({
      code: "invalid_input",
    });
  });
});

describe("deactivateUser", () => {
  it("ends the user's active sessions immediately (CHF-07)", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const session = await login({ identifier: "chief@example.test", password: TEST_PASSWORD });
    if (!session.ok) throw new Error("login failed");

    await deactivateUser(admin.ctx, chief.id);

    expect(await resolveSession(session.sessionToken)).toBeNull();
  });

  it("blocks further logins and records who deactivated the account", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });

    await deactivateUser(admin.ctx, chief.id);

    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(false);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: chief.id } });
    expect(stored.deactivatedById).toBe(admin.user.id);
    expect(stored.deactivatedAt).toBeInstanceOf(Date);
  });

  it("refuses to deactivate one's own account", async () => {
    const admin = await actor("admin");
    await expect(deactivateUser(admin.ctx, admin.user.id)).rejects.toMatchObject({ code: "cannot_deactivate_self" });
  });

  it("refuses a project chief", async () => {
    const chief = await actor("project_chief");
    const other = await createUser({ roles: ["project_chief"] });
    await expect(deactivateUser(chief.ctx, other.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: other.id } })).status).toBe("active");
  });

  it("refuses an admin who targets a super admin", async () => {
    const admin = await actor("admin");
    const superAdmin = await createUser({ roles: ["super_admin"] });
    await expect(deactivateUser(admin.ctx, superAdmin.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("reports an unknown user as not found", async () => {
    const admin = await actor("admin");
    await expect(deactivateUser(admin.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("activateUser", () => {
  it("lets a deactivated user log in again", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test", status: "deactivated" });
    await activateUser(admin.ctx, chief.id);
    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(true);
  });
});

describe("resetCredentials", () => {
  it("replaces the password with a temporary one that must be changed", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });

    await resetCredentials(admin.ctx, chief.id, { kind: "temporary_password", password: "Temporary-pass-77" });

    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(false);
    const result = await login({ identifier: "chief@example.test", password: "Temporary-pass-77" });
    expect(result.ok && result.mustChangePassword).toBe(true);
  });

  it("ends the user's active sessions", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const session = await login({ identifier: "chief@example.test", password: TEST_PASSWORD });
    if (!session.ok) throw new Error("login failed");

    await resetCredentials(admin.ctx, chief.id, { kind: "temporary_password", password: "Temporary-pass-77" });

    expect(await resolveSession(session.sessionToken)).toBeNull();
  });

  it("clears a lockout", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    for (let i = 0; i < 5; i++) await login({ identifier: "chief@example.test", password: "wrong-password-1" });

    await resetCredentials(admin.ctx, chief.id, { kind: "temporary_password", password: "Temporary-pass-77" });

    expect((await login({ identifier: "chief@example.test", password: "Temporary-pass-77" })).ok).toBe(true);
  });

  it("refuses a project chief", async () => {
    const chief = await actor("project_chief");
    const other = await createUser({ roles: ["project_chief"] });
    await expect(
      resetCredentials(chief.ctx, other.id, { kind: "temporary_password", password: "Temporary-pass-77" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateEmployeeProfile", () => {
  it("lets an admin change a chief's profile and audits the change", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"] });

    await updateEmployeeProfile(admin.ctx, chief.id, { phone: "+216 55 111 222", jobTitle: "Senior chief" });

    const profile = await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: chief.id } });
    expect(profile).toMatchObject({ phone: "+216 55 111 222", jobTitle: "Senior chief" });
    const audit = await prisma.auditLog.findMany({ where: { entityId: chief.id, action: "account.profile_updated" } });
    expect(audit).toHaveLength(1);
  });

  it("refuses a chief who tries to change another employee's account (CHF-17)", async () => {
    const chief = await actor("project_chief");
    const other = await createUser({ roles: ["project_chief"] });
    await expect(updateEmployeeProfile(chief.ctx, other.id, { phone: "000" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("setUserRoles", () => {
  it("replaces the user's roles and keeps the old assignment as revoked history", async () => {
    const admin = await actor("admin");
    const user = await createUser({ roles: ["technician"] });

    await setUserRoles(admin.ctx, user.id, ["project_chief"]);

    const ctx = await contextFor(user.id);
    expect(ctx.permissions.has("completion.submit")).toBe(true);
    const history = await prisma.userRoleAssignment.findMany({ where: { userId: user.id }, include: { role: true } });
    const technician = history.find((h) => h.role.key === "technician");
    expect(technician?.revokedAt).toBeInstanceOf(Date);
    expect(technician?.revokedById).toBe(admin.user.id);
  });

  it("refuses a change to one's own roles", async () => {
    const superAdmin = await actor("super_admin");
    await expect(setUserRoles(superAdmin.ctx, superAdmin.user.id, ["finance"])).rejects.toMatchObject({
      code: "cannot_change_own_roles",
    });
  });

  it("refuses an admin who tries to grant the admin role", async () => {
    const admin = await actor("admin");
    const user = await createUser({ roles: ["technician"] });
    await expect(setUserRoles(admin.ctx, user.id, ["admin"])).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("audit log", () => {
  it("cannot be updated", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);
    await expect(prisma.auditLog.updateMany({ data: { action: "tampered" } })).rejects.toThrow(/append-only/);
  });

  it("cannot be deleted from", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow(/append-only/);
  });
});

describe("listEmployees", () => {
  it("shows an admin every employee with name, status and roles", async () => {
    const admin = await actor("admin");
    await createEmployee(admin.ctx, chiefInput);

    const employees = await listEmployees(admin.ctx);

    const chief = employees.find((e) => e.email === "new.chief@example.test");
    expect(chief).toMatchObject({ fullName: "Nadia Chief", status: "active", roles: ["project_chief"] });
    expect(employees.some((e) => e.id === admin.user.id)).toBe(true);
  });

  it("never returns password hashes", async () => {
    const admin = await actor("admin");
    const employees = await listEmployees(admin.ctx);
    expect(JSON.stringify(employees)).not.toContain("scrypt$");
  });

  it("refuses a project chief", async () => {
    const chief = await actor("project_chief");
    await expect(listEmployees(chief.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("getEmployee", () => {
  it("returns the profile and roles of one employee to an admin", async () => {
    const admin = await actor("admin");
    const { user } = await createEmployee(admin.ctx, chiefInput);

    const employee = await getEmployee(admin.ctx, user.id);

    expect(employee).toMatchObject({
      email: "new.chief@example.test",
      fullName: "Nadia Chief",
      jobTitle: "Project chief",
      roles: ["project_chief"],
    });
  });

  it("reports an unknown employee as not found", async () => {
    const admin = await actor("admin");
    await expect(getEmployee(admin.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses a project chief", async () => {
    const chief = await actor("project_chief");
    const other = await createUser({ roles: ["project_chief"] });
    await expect(getEmployee(chief.ctx, other.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
