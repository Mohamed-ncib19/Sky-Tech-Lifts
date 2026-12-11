import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { notFound } from "next/navigation";
import { createContractAction } from "@/app/contract-actions";
import { listCustomers } from "@/modules/customers";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listContractElevators } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { ContractCustomerPicker, ContractForm } from "@/ui/contract-forms";
import { Text } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";

export const generateMetadata = pageTitle("meta.newContract");

// A new contract in two steps: whose it is, then which of that customer's
// elevators it covers and its dates.
export default async function NewContractPage({ searchParams }: PageProps<"/admin/contracts/new">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "maintenance.contract.manage")) notFound();
  const { customer: chosen } = await searchParams;
  const customers = await orNotFound(listCustomers(session.ctx));
  const customer = typeof chosen === "string" && isUuid(chosen) ? customers.find((entry) => entry.id === chosen) : undefined;
  const elevators = customer ? await orNotFound(listContractElevators(session.ctx, customer.id)) : [];

  return (
    <Page title={t("meta.newContract")} crumbs={[{ label: t("pages.contracts.title"), href: "/admin/contracts" }]}>
      <Panel title={t("ctr.step1")} isRegion>
        {customers.length === 0 ? (
          <Text color="secondary">{t("ctr.noCustomers")}</Text>
        ) : (
          <ContractCustomerPicker
            key={customer?.id ?? "none"}
            customers={customers.map((entry) => ({ value: entry.id, label: entry.name }))}
            customerId={customer?.id}
          />
        )}
      </Panel>

      {customer ? (
        <Panel title={t("ctr.step2", { name: customer.name })} isRegion regionLabel={t("meta.contract")}>
          {elevators.length === 0 ? (
            <Text color="secondary">{t("ctr.noElevators", { name: customer.name })}</Text>
          ) : (
            <ContractForm
              cancelHref="/admin/contracts"
              action={createContractAction.bind(null, customer.id)}
              elevators={elevators.map((elevator) => ({
                value: elevator.id,
                label: `${elevator.reference}, ${elevator.buildingName}${elevatorTypeLabel(elevator.elevatorType, locale) ? `, ${elevatorTypeLabel(elevator.elevatorType, locale)}` : ""}`,
              }))}
              today={new Date().toISOString().slice(0, 10)}
            />
          )}
        </Panel>
      ) : null}
    </Page>
  );
}
