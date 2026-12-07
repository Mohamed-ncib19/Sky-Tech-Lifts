import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listCustomers } from "@/modules/customers";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, Link, Text, VStack } from "@/ui/ds";
import { EmptyState } from "@/ui/kpi";
import { CUSTOMER_TYPES } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Clients & buildings" };

export default async function CustomersPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const customers = await orNotFound(listCustomers(session.ctx));

  return (
    <Page
      title={t("pages.customers.title")}
      actions={<Button label={t("pages.customers.new")} href="/admin/customers/new" variant="primary" />}>
      {customers.length === 0 ? (
        <EmptyState
          title={t("pages.customers.emptyTitle")}
          description={t("pages.customers.emptyDesc")}
          actionLabel={t("pages.projects.new")}
          actionHref="/admin/projects/new"
        />
      ) : (
        <TableRegion label={t("pages.customers.title")}>
          <DataTable
            label={t("pages.customers.title")}
            columns={[
              { key: "customer", header: t("col.customer"), grow: 2, minWidth: 200 },
              { key: "type", header: t("col.type"), minWidth: 130 },
              { key: "city", header: t("col.city"), minWidth: 130 },
              { key: "buildings", header: t("col.buildings"), align: "end", minWidth: 100 },
              { key: "projects", header: t("col.projects"), align: "end", minWidth: 100 },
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
        </TableRegion>
      )}
    </Page>
  );
}
