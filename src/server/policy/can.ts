import type { PermissionKey } from "@/domain/permissions";

// Who is making the request and what they may do. Built once per request from the session.
export type AccessContext = {
  userId: string;
  userType: "internal" | "client";
  permissions: ReadonlySet<PermissionKey>;
  // Client users only: the customer they belong to and the buildings they may see.
  customerId?: string;
  buildingIds?: "all" | string[];
};

export function can(ctx: AccessContext, permission: PermissionKey): boolean {
  return ctx.permissions.has(permission);
}
