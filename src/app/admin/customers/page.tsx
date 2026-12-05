import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { listCustomers } from "@/server/services/customers";
import { DataTable } from "@/ui/data-table";
import { Button, Card, Link, Text, VStack } from "@/ui/ds";
import { EmptyState } from "@/ui/kpi";
import { CUSTOMER_TYPES } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Clients & Buildings" };

export default async function CustomersPage() {
  const session = await requireArea("admin");
  const customers = await orNotFound(listCustomers(session.ctx));

  return (
    <Page
      title="Clients & Buildings"
      actions={<Button label="Add a customer" href="/admin/customers/new" variant="primary" />}>
      {customers.length === 0 ? (
        <EmptyState
          title="No customers yet"
          description="Add a customer here, or create one together with its first project."
          actionLabel="New project"
          actionHref="/admin/projects/new"
        />
      ) : (
        <Card>
          <DataTable
            label="Customers"
            columns={[
              { key: "customer", header: "Customer" },
              { key: "type", header: "Type" },
              { key: "city", header: "City" },
              { key: "buildings", header: "Buildings", align: "end" },
              { key: "projects", header: "Projects", align: "end" },
            ]}
            rows={customers.map((customer) => ({
              id: customer.id,
              cells: {
                customer: (
                  <VStack gap={0}>
                    <Link href={`/admin/customers/${customer.id}`}>{customer.name}</Link>
                    {customer.phone ? (
                      <Text type="supporting" color="secondary">
                        {customer.phone}
                      </Text>
                    ) : null}
                  </VStack>
                ),
                type: customer.customerType ? (CUSTOMER_TYPES[customer.customerType] ?? customer.customerType) : "—",
                city: customer.city ?? "—",
                buildings: customer.buildingCount,
                projects: customer.projectCount,
              },
            }))}
          />
        </Card>
      )}
    </Page>
  );
}
