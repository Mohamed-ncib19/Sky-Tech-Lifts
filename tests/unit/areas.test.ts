import { describe, expect, it } from "vitest";
import { canAccessArea, homeAreaFor } from "@/domain/areas";
import { DEFAULT_ROLE_PERMISSIONS, type RoleKey } from "@/domain/permissions";
import type { AccessContext } from "@/server/policy/can";

function contextFor(role: RoleKey): AccessContext {
  return {
    userId: "u",
    userType: role === "client" ? "client" : "internal",
    permissions: new Set(DEFAULT_ROLE_PERMISSIONS[role]),
  };
}

describe("homeAreaFor", () => {
  it.each([
    ["super_admin", "admin"],
    ["admin", "admin"],
    ["project_manager", "admin"],
    ["finance", "admin"],
    ["project_chief", "field"],
    ["technician", "field"],
    ["maintenance_chief", "field"],
    ["repair_chief", "field"],
    ["client", "portal"],
  ] as const)("sends a %s to the %s area", (role, area) => {
    expect(homeAreaFor(contextFor(role))).toBe(area);
  });

  it("returns nothing for a user without any usable permission", () => {
    expect(homeAreaFor({ userId: "u", userType: "internal", permissions: new Set() })).toBeNull();
  });
});

describe("canAccessArea", () => {
  it("keeps project chiefs and technicians out of the admin area", () => {
    expect(canAccessArea(contextFor("project_chief"), "admin")).toBe(false);
    expect(canAccessArea(contextFor("technician"), "admin")).toBe(false);
    expect(canAccessArea(contextFor("maintenance_chief"), "admin")).toBe(false);
    expect(canAccessArea(contextFor("repair_chief"), "admin")).toBe(false);
  });

  it("keeps clients out of the admin and field areas", () => {
    expect(canAccessArea(contextFor("client"), "admin")).toBe(false);
    expect(canAccessArea(contextFor("client"), "field")).toBe(false);
  });

  it("keeps internal users out of the client portal, even with the portal permission", () => {
    const ctx: AccessContext = { userId: "u", userType: "internal", permissions: new Set(["portal.access"]) };
    expect(canAccessArea(ctx, "portal")).toBe(false);
  });

  it("keeps finance out of the field area", () => {
    expect(canAccessArea(contextFor("finance"), "field")).toBe(false);
  });

  it("lets a client into the portal", () => {
    expect(canAccessArea(contextFor("client"), "portal")).toBe(true);
  });
});
