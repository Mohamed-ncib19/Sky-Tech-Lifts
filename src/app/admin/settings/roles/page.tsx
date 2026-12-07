import type { Metadata } from "next";
import { PERMISSIONS, type PermissionKey } from "@/domain/permissions";
import { getRoleMatrix } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { ActionDialog } from "@/ui/action-dialog";
import { RolePermissionsForm } from "@/ui/business-forms";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Text } from "@/ui/ds";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";
import { setRolePermissionsAction } from "./actions";

export const metadata: Metadata = { title: "Roles and permissions" };

// The portal's two permissions are not offered to the roles of employees.
const PORTAL: string[] = ["portal.access", "maintenance.request.submit"];
const OFFERED = (Object.entries(PERMISSIONS) as [PermissionKey, string][]).filter(([key]) => !PORTAL.includes(key)).map(([key, label]) => ({ key, label }));

// Which role may do what (RBAC-02). A change applies from each person's next
// page and is written to the audit log.
export default async function RolesPage() {
  const session = await requireArea("admin");
  const roles = await orNotFound(getRoleMatrix(session.ctx));
  return (
    <Page title="Settings">
      <SettingsTabs ctx={session.ctx} value="roles" />
      <Text color="secondary">Each role and what it may do. The client role is fixed: it holds the portal and nothing else.</Text>
      <TableRegion label="Roles">
        <DataTable
          label="Roles and permissions"
          columns={[
            { key: "role", header: "Role", minWidth: 160 },
            { key: "holds", header: "May", grow: 4, minWidth: 320 },
            { key: "edit", header: "", align: "end", minWidth: 110 },
          ]}
          rows={roles.map((role) => ({
            id: role.key,
            cells: {
              role: role.name,
              holds: (
                <Text type="supporting" color="secondary">
                  {role.permissions.length === 0 ? "Nothing" : role.permissions.map((key) => PERMISSIONS[key] ?? key).join(". ")}
                </Text>
              ),
              edit: role.editable ? (
                <ActionDialog label={`Change ${role.name}`} shown="Change" title={`What ${role.name} may do`} variant="ghost" size="sm" width={640}>
                  <RolePermissionsForm action={setRolePermissionsAction.bind(null, role.key)} permissions={OFFERED} held={role.permissions} />
                </ActionDialog>
              ) : null,
            },
          }))}
        />
      </TableRegion>
    </Page>
  );
}
