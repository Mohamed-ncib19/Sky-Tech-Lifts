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
import { labelFor, roleLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("settings.tab.roles");

// The portal's two permissions are not offered to the roles of employees.
const PORTAL: string[] = ["portal.access", "maintenance.request.submit"];
const OFFERED = (Object.entries(PERMISSIONS) as [PermissionKey, string][]).filter(([key]) => !PORTAL.includes(key));

// Which role may do what (RBAC-02). A change applies from each person's next
// page and is written to the audit log.
export default async function RolesPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const roles = await orNotFound(getRoleMatrix(session.ctx));
  const permission = (key: string, fallback?: string) => labelFor("permission", key, locale, fallback);
  const offered = OFFERED.map(([key, label]) => ({ key, label: permission(key, label) }));
  return (
    <Page title={t("settings.tab.roles")}>
      <SettingsTabs ctx={session.ctx} value="roles" />
      <Text color="secondary">{t("roles.intro")}</Text>
      <TableRegion label={t("col.roles")} count={roles.length}>
        <DataTable
          label={t("settings.tab.roles")}
          columns={[
            { key: "role", header: t("roles.role"), minWidth: 160 },
            { key: "holds", header: t("roles.may"), grow: 4, minWidth: 320 },
            { key: "edit", header: "", align: "end", minWidth: 110 },
          ]}
          rows={roles.map((role) => ({
            id: role.key,
            cells: {
              role: <Text weight="semibold">{roleLabel(role.key, locale)}</Text>,
              holds: (
                <Text type="supporting" color="secondary">
                  {role.permissions.length === 0 ? t("roles.nothing") : role.permissions.map((key) => permission(key, PERMISSIONS[key])).join(". ")}
                </Text>
              ),
              edit: role.editable ? (
                <ActionDialog
                  label={t("roles.change", { name: roleLabel(role.key, locale) })}
                  shown={t("stage.change")}
                  title={t("roles.changeTitle", { name: roleLabel(role.key, locale) })}
                  variant="ghost"
                  size="sm"
                  width={640}>
                  <RolePermissionsForm action={setRolePermissionsAction.bind(null, role.key)} permissions={offered} held={role.permissions} />
                </ActionDialog>
              ) : null,
            },
          }))}
        />
      </TableRegion>
    </Page>
  );
}
