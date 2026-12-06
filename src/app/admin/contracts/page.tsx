import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { listContracts } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { DataTable } from "@/ui/data-table";
import { Button, Link, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Contracts" };

// Every maintenance contract (Module H), by customer.
export default async function ContractsPage() {
  const session = await requireArea("admin");
  const contracts = await orNotFound(listContracts(session.ctx));
  const manages = can(session.ctx, "maintenance.contract.manage");
  const add = manages ? <Button label="New contract" href="/admin/contracts/new" variant="primary" /> : undefined;

  return (
    <Page title="Contracts" actions={add}>
      {contracts.length === 0 ? (
        <EmptyState
          title="No maintenance contract yet"
          description="A contract names a customer, the elevators it covers and its dates. Inspections are then planned under it."
        />
      ) : (
        <Panel title={`Contracts (${contracts.length})`} isRegion regionLabel="Contracts">
          <DataTable
            label="Maintenance contracts"
            columns={[
              { key: "contract", header: "Contract", grow: 1.6, minWidth: 150 },
              { key: "customer", header: "Customer", grow: 2.4, minWidth: 200 },
              { key: "period", header: "From, until", grow: 2.4, minWidth: 210 },
              { key: "elevators", header: "Elevators", align: "end", minWidth: 100 },
              { key: "state", header: "State", grow: 1.4, minWidth: 140 },
            ]}
            rows={contracts.map((contract) => ({
              id: contract.id,
              cells: {
                contract: <Link href={`/admin/contracts/${contract.id}`}>{contract.reference}</Link>,
                customer: <Text>{contract.customerName}</Text>,
                period: (
                  <Text>
                    {formatDate(contract.startDate)}, {contract.endDate ? formatDate(contract.endDate) : "no end"}
                  </Text>
                ),
                elevators: <Text>{contract.elevatorCount}</Text>,
                state: <StatusBadge status={`contract.${contract.state}`} />,
              },
            }))}
          />
        </Panel>
      )}
    </Page>
  );
}
