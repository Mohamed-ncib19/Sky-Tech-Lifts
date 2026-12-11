import type { PermissionKey } from "@/domain/permissions";
import type { AccessContext } from "@/server/policy/can";

// The three experiences of the application (docs/PROJECT_OVERVIEW.md).
export type Area = "admin" | "field" | "portal";

// Holding any one of these gives an internal user a reason to be in the area.
const ADMIN_AREA_PERMISSIONS: PermissionKey[] = [
  "system.settings.manage",
  "role.manage",
  "account.manage_admins",
  "account.manage_employees",
  "account.manage_clients",
  "project.view_all",
  "project.assign_own",
  "task.manage",
  "task.manage_own_projects",
  "task.review",
  "task.review_own_projects",
  "completion.review",
  "maintenance.request.review",
  "maintenance.view_all",
  "inventory.manage",
  "finance.view",
  "finance.manage",
  "audit.view",
];
const FIELD_AREA_PERMISSIONS: PermissionKey[] = ["task.execute", "completion.submit", "maintenance.execute", "maintenance.lead"];

const holdsAny = (ctx: AccessContext, permissions: PermissionKey[]) => permissions.some((p) => ctx.permissions.has(p));

export function canAccessArea(ctx: AccessContext, area: Area): boolean {
  if (area === "portal") return ctx.userType === "client" && ctx.permissions.has("portal.access");
  if (ctx.userType !== "internal") return false;
  return holdsAny(ctx, area === "admin" ? ADMIN_AREA_PERMISSIONS : FIELD_AREA_PERMISSIONS);
}

// Where a user lands after login.
export function homeAreaFor(ctx: AccessContext): Area | null {
  const order: Area[] = ["portal", "admin", "field"];
  return order.find((area) => canAccessArea(ctx, area)) ?? null;
}
