import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_KEYS,
  type PermissionKey,
  type RoleKey,
} from "@/domain/permissions";
import { can, type AccessContext } from "@/server/policy/can";

function contextFor(role: RoleKey): AccessContext {
  return {
    userId: "00000000-0000-0000-0000-000000000001",
    userType: role === "client" ? "client" : "internal",
    permissions: new Set(DEFAULT_ROLE_PERMISSIONS[role]),
  };
}

function expectDenied(role: RoleKey, permissions: PermissionKey[]) {
  const ctx = contextFor(role);
  const wronglyAllowed = permissions.filter((p) => can(ctx, p));
  expect(wronglyAllowed).toEqual([]);
}

function expectAllowed(role: RoleKey, permissions: PermissionKey[]) {
  const ctx = contextFor(role);
  const wronglyDenied = permissions.filter((p) => !can(ctx, p));
  expect(wronglyDenied).toEqual([]);
}

describe("can()", () => {
  it("allows a permission the context holds", () => {
    const ctx: AccessContext = { userId: "u", userType: "internal", permissions: new Set(["task.review"]) };
    expect(can(ctx, "task.review")).toBe(true);
  });

  it("denies a permission the context does not hold", () => {
    const ctx: AccessContext = { userId: "u", userType: "internal", permissions: new Set(["task.execute"]) };
    expect(can(ctx, "task.review")).toBe(false);
  });
});

describe("default role permission matrix", () => {
  it("defines permissions for all nine roles", () => {
    expect([...ROLE_KEYS].sort()).toEqual(
      ["admin", "client", "finance", "maintenance_chief", "project_chief", "project_manager", "repair_chief", "super_admin", "technician"].sort(),
    );
    for (const role of ROLE_KEYS) expect(DEFAULT_ROLE_PERMISSIONS[role]).toBeDefined();
  });

  it("only grants permissions that exist in the catalogue", () => {
    const unknown = ROLE_KEYS.flatMap((role) =>
      DEFAULT_ROLE_PERMISSIONS[role].filter((p) => !PERMISSION_KEYS.includes(p)),
    );
    expect(unknown).toEqual([]);
  });

  it("lets a project chief execute work and submit evidence and reports", () => {
    expectAllowed("project_chief", ["task.execute", "completion.submit", "maintenance.execute"]);
  });

  it("denies a project chief everything listed in CHF-17", () => {
    expectDenied("project_chief", [
      "account.manage_admins",
      "account.manage_employees",
      "account.manage_clients",
      "finance.view",
      "finance.manage",
      "project.archive",
      "system.settings.manage",
      "role.manage",
      "completion.review",
      "maintenance.request.review",
      "maintenance.assign",
      "maintenance.report.review",
      "task.review",
      "project.view_all",
    ]);
  });

  it("lets a technician execute assigned work but not submit final completion", () => {
    expectAllowed("technician", ["task.execute", "maintenance.execute"]);
    expectDenied("technician", ["completion.submit", "completion.review", "task.review"]);
  });

  it("lets an admin run operations: accounts, projects, tasks, reviews, maintenance", () => {
    expectAllowed("admin", [
      "account.manage_employees",
      "account.manage_clients",
      "project.view_all",
      "project.create",
      "project.assign",
      "task.manage",
      "task.review",
      "completion.review",
      "maintenance.request.review",
      "maintenance.schedule",
      "maintenance.assign",
      "maintenance.report.review",
      "maintenance.view_all",
    ]);
  });

  it("denies an admin system configuration, admin accounts and finance by default", () => {
    expectDenied("admin", [
      "system.settings.manage",
      "role.manage",
      "account.manage_admins",
      "finance.view",
      "finance.manage",
      "completion.submit",
    ]);
  });

  it("limits a project manager to their own projects", () => {
    expectAllowed("project_manager", ["project.assign_own", "task.manage_own_projects", "task.review_own_projects"]);
    expectDenied("project_manager", ["project.view_all", "task.manage", "task.review", "completion.review"]);
  });

  it("grants finance only financial permissions", () => {
    expect([...DEFAULT_ROLE_PERMISSIONS.finance].sort()).toEqual(["finance.manage", "finance.view"]);
  });

  it("grants a client only portal access and request submission", () => {
    expect([...DEFAULT_ROLE_PERMISSIONS.client].sort()).toEqual(["maintenance.request.submit", "portal.access"]);
  });

  it("gives the super admin configuration, admin accounts and finance", () => {
    expectAllowed("super_admin", [
      "system.settings.manage",
      "role.manage",
      "account.manage_admins",
      "finance.view",
      "finance.manage",
      "audit.view",
    ]);
  });
});

describe("maintenance and repair chiefs", () => {
  it("lead the work given to them and carry out visits", () => {
    for (const role of ["maintenance_chief", "repair_chief"] as const) {
      expectAllowed(role, ["maintenance.lead", "maintenance.execute"]);
    }
  });

  it("decide on nothing for the whole company: no review, planning or view of all maintenance", () => {
    for (const role of ["maintenance_chief", "repair_chief"] as const) {
      expectDenied(role, [
        "maintenance.request.review",
        "maintenance.schedule",
        "maintenance.assign",
        "maintenance.report.review",
        "maintenance.view_all",
        "maintenance.contract.manage",
        "project.view_all",
        "finance.view",
      ]);
    }
  });

  it("is given to nobody else by default", () => {
    const holders = ROLE_KEYS.filter((role) => DEFAULT_ROLE_PERMISSIONS[role].includes("maintenance.lead"));
    expect(holders.sort()).toEqual(["maintenance_chief", "repair_chief"]);
  });
});
