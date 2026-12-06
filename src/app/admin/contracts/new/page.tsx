import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createContractAction } from "@/app/contract-actions";
import { listCustomers } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listContractElevators } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { ContractCustomerPicker, ContractForm } from "@/ui/contract-forms";
import { Text } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "New contract" };

// A new contract in two steps: whose it is, then which of that customer's
// elevators it covers and its dates.
export default async function NewContractPage({ searchParams }: PageProps<"/admin/contracts/new">) {
  const session = await requireArea("admin");
  if (!can(session.ctx, "maintenance.contract.manage")) notFound();
  const { customer: chosen } = await searchParams;
  const customers = await orNotFound(listCustomers(session.ctx));
  const customer = typeof chosen === "string" && isUuid(chosen) ? customers.find((entry) => entry.id === chosen) : undefined;
  const elevators = customer ? await orNotFound(listContractElevators(session.ctx, customer.id)) : [];

  return (
    <Page title="New contract" crumbs={[{ label: "Contracts", href: "/admin/contracts" }]}>
      <Panel title="Customer" isRegion>
        {customers.length === 0 ? (
          <Text color="secondary">Add a customer first. A contract belongs to a customer.</Text>
        ) : (
          <ContractCustomerPicker
            key={customer?.id ?? "none"}
            customers={customers.map((entry) => ({ value: entry.id, label: entry.name }))}
            customerId={customer?.id}
          />
        )}
      </Panel>

      {customer ? (
        <Panel title={`Contract for ${customer.name}`} isRegion regionLabel="Contract">
          {elevators.length === 0 ? (
            <Text color="secondary">{customer.name} has no elevator on record yet. Elevators are added on a project of this customer.</Text>
          ) : (
            <ContractForm
              action={createContractAction.bind(null, customer.id)}
              elevators={elevators.map((elevator) => ({
                value: elevator.id,
                label: `${elevator.reference}, ${elevator.buildingName}${elevator.elevatorType ? `, ${elevator.elevatorType}` : ""}`,
              }))}
              today={new Date().toISOString().slice(0, 10)}
            />
          )}
        </Panel>
      ) : null}
    </Page>
  );
}
