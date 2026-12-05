import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS, ROLE_KEYS } from "@/domain/permissions";
import { prisma } from "@/server/db";
import { syncAccessControl } from "@/server/services/access-control";
import { contextFor, createUser } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function permissionKeysOf(roleKey: string) {
  const rows = await prisma.rolePermission.findMany({
    where: { role: { key: roleKey } },
    include: { permission: true },
  });
  return rows.map((r) => r.permission.key).sort();
}

describe("access control seed", () => {
  it("creates the seven roles and the whole permission catalogue", async () => {
    const roles = await prisma.role.findMany();
    const permissions = await prisma.permission.findMany();
    expect(roles.map((r) => r.key).sort()).toEqual([...ROLE_KEYS].sort());
    expect(permissions.map((p) => p.key).sort()).toEqual([...PERMISSION_KEYS].sort());
  });

  it("gives each role its default permissions", async () => {
    for (const role of ROLE_KEYS) {
      expect(await permissionKeysOf(role)).toEqual([...DEFAULT_ROLE_PERMISSIONS[role]].sort());
    }
  });

  it("keeps a customised matrix when the seed runs again", async () => {
    const finance = await prisma.role.findUniqueOrThrow({ where: { key: "finance" } });
    const auditView = await prisma.permission.findUniqueOrThrow({ where: { key: "audit.view" } });
    await prisma.rolePermission.create({ data: { roleId: finance.id, permissionId: auditView.id } });

    await syncAccessControl(prisma);

    expect(await permissionKeysOf("finance")).toEqual(["audit.view", "finance.manage", "finance.view"]);
    await seedAccessControl();
  });
});

describe("loadAccessContext", () => {
  it("collects the permissions of the user's role from the database", async () => {
    const chief = await createUser({ roles: ["project_chief"] });
    const ctx = await contextFor(chief.id);
    expect([...ctx.permissions].sort()).toEqual([...DEFAULT_ROLE_PERMISSIONS.project_chief].sort());
    expect(ctx.userType).toBe("internal");
    expect(ctx.userId).toBe(chief.id);
  });

  it("unions the permissions of several roles", async () => {
    const user = await createUser({ roles: ["project_chief", "finance"] });
    const ctx = await contextFor(user.id);
    expect(ctx.permissions.has("completion.submit")).toBe(true);
    expect(ctx.permissions.has("finance.view")).toBe(true);
  });

  it("ignores a revoked role assignment", async () => {
    const user = await createUser({ roles: ["project_chief", "finance"] });
    await prisma.userRoleAssignment.updateMany({
      where: { userId: user.id, role: { key: "finance" } },
      data: { revokedAt: new Date() },
    });
    const ctx = await contextFor(user.id);
    expect(ctx.permissions.has("finance.view")).toBe(false);
    expect(ctx.permissions.has("completion.submit")).toBe(true);
  });
});

describe("a permission added to the catalogue later", () => {
  it("is granted to the roles whose default matrix includes it, without touching other grants", async () => {
    // Simulate an installation made before "customer.manage" existed.
    const permission = await prisma.permission.findUniqueOrThrow({ where: { key: "customer.manage" } });
    await prisma.rolePermission.deleteMany({ where: { permissionId: permission.id } });
    await prisma.permission.delete({ where: { id: permission.id } });
    // ...on which finance had been given an extra permission by a Super Admin.
    const finance = await prisma.role.findUniqueOrThrow({ where: { key: "finance" } });
    const auditView = await prisma.permission.findUniqueOrThrow({ where: { key: "audit.view" } });
    await prisma.rolePermission.create({ data: { roleId: finance.id, permissionId: auditView.id } });

    await syncAccessControl(prisma);

    expect(await permissionKeysOf("admin")).toContain("customer.manage");
    expect(await permissionKeysOf("project_chief")).not.toContain("customer.manage");
    expect(await permissionKeysOf("finance")).toEqual(["audit.view", "finance.manage", "finance.view"]);
    await seedAccessControl();
  });
});
