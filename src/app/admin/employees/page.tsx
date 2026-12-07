import type { Metadata } from "next";
import { roleLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { listEmployees } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, Link, Text, VStack } from "@/ui/ds";
import { formatDateTime } from "@/ui/format";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "People" };

export default async function EmployeesPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const employees = await orNotFound(listEmployees(session.ctx));

  return (
    <Page title={t("pages.employees.title")} actions={<Button label={t("pages.employees.new")} href="/admin/employees/new" variant="primary" />}>
      <TableRegion label={t("pages.employees.title")}>
        <DataTable
          label={t("pages.employees.title")}
          columns={[
            { key: "name", header: t("col.name"), grow: 2, minWidth: 200 },
            { key: "roles", header: t("col.roles"), grow: 1.5, minWidth: 160 },
            { key: "status", header: t("col.status"), minWidth: 130 },
            { key: "lastLogin", header: t("col.lastLogin"), minWidth: 160 },
          ]}
          rows={employees.map((employee) => ({
            id: employee.id,
            cells: {
              name: (
                <VStack gap={0}>
                  <Link href={`/admin/employees/${employee.id}`}>{employee.fullName}</Link>
                  <Text type="supporting" color="secondary">
                    {employee.email}
                  </Text>
                </VStack>
              ),
              roles: employee.roles.map((role) => roleLabel(role, locale)).join(", ") || t("pages.employees.noRole"),
              status: <StatusBadge status={employee.status} />,
              lastLogin: employee.lastLoginAt ? formatDateTime(employee.lastLoginAt, locale) : t("pages.employees.never"),
            },
          }))}
        />
      </TableRegion>
    </Page>
  );
}
