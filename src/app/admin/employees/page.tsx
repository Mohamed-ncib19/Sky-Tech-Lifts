import type { Metadata } from "next";
import { ROLES } from "@/domain/permissions";
import { requireArea } from "@/server/auth/session";
import { listEmployees } from "@/server/services/accounts";
import { DataTable } from "@/ui/data-table";
import { Button, Card, Link, Text, VStack } from "@/ui/ds";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Employees" };

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default async function EmployeesPage() {
  const session = await requireArea("admin");
  const employees = await orNotFound(listEmployees(session.ctx));

  return (
    <Page title="Employees" actions={<Button label="Add an employee" href="/admin/employees/new" variant="primary" />}>
      <Card>
        <DataTable
          label="Employees"
          columns={[
            { key: "name", header: "Name" },
            { key: "roles", header: "Roles" },
            { key: "status", header: "Status" },
            { key: "lastLogin", header: "Last sign-in" },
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
              roles: employee.roles.map((role) => ROLES[role]).join(", ") || "No role",
              status: <StatusBadge status={employee.status} />,
              lastLogin: employee.lastLoginAt ? dateFormat.format(employee.lastLoginAt) : "Never",
            },
          }))}
        />
      </Card>
    </Page>
  );
}
