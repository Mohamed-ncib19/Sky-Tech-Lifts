import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listContracts } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, Link, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Contracts" };

// Every maintenance contract (Module H), by customer.
export default async function ContractsPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const contracts = await orNotFound(listContracts(session.ctx));
  const manages = can(session.ctx, "maintenance.contract.manage");
  const add = manages ? <Button label={t("pages.contracts.new")} href="/admin/contracts/new" variant="primary" /> : undefined;

  return (
    <Page title={t("pages.contracts.title")} actions={add}>
      {contracts.length === 0 ? (
        <EmptyState title={t("pages.contracts.emptyTitle")} description={t("pages.contracts.emptyDesc")} />
      ) : (
        <TableRegion label={`${t("pages.contracts.title")} (${contracts.length})`}>
          <DataTable
            label={t("pages.contracts.title")}
            columns={[
              { key: "contract", header: t("col.contract"), grow: 1.6, minWidth: 150 },
              { key: "customer", header: t("col.customer"), grow: 2.4, minWidth: 200 },
              { key: "period", header: t("col.period"), grow: 2.4, minWidth: 210 },
              { key: "elevators", header: t("col.elevators"), align: "end", minWidth: 100 },
              { key: "state", header: t("col.state"), grow: 1.4, minWidth: 140 },
            ]}
            rows={contracts.map((contract) => ({
              id: contract.id,
              cells: {
                contract: (
                  <Link href={`/admin/contracts/${contract.id}`} className="font-condensed tabular-nums">
                    {contract.reference}
                  </Link>
                ),
                customer: <Text>{contract.customerName}</Text>,
                period: (
                  <Text>
                    {formatDate(contract.startDate, locale)} → {contract.endDate ? formatDate(contract.endDate, locale) : t("common.noEnd")}
                  </Text>
                ),
                elevators: <Text>{contract.elevatorCount}</Text>,
                state: <StatusBadge status={`contract.${contract.state}`} />,
              },
            }))}
          />
        </TableRegion>
      )}
    </Page>
  );
}
