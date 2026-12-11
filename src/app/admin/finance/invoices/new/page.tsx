import { notFound } from "next/navigation";
import { STANDARD_VAT_RATE } from "@/domain/money";
import { elevatorTypeLabel, translate } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { listCustomerOptions } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listProjectBilling } from "@/modules/projects";
import { getCompanyProfile } from "@/server/company";
import { can } from "@/server/policy/can";
import { InvoiceForm, type InvoiceLineDraft } from "@/ui/business-forms";
import { FormCard } from "@/ui/fields";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../../form-helpers";
import { createInvoiceAction } from "../../actions";

export const generateMetadata = pageTitle("meta.newInvoice");

// A new invoice. Opened from a project (?project=<id>), the customer and the
// project are already chosen and the lines are its elevators at their price;
// choosing a project in the form does the same.
export default async function NewInvoicePage({ searchParams }: PageProps<"/admin/finance/invoices/new">) {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "finance.manage")) notFound();
  const { project: chosen } = await searchParams;
  const [customers, projects, company] = await orNotFound(
    Promise.all([listCustomerOptions(session.ctx), listProjectBilling(session.ctx), getCompanyProfile()]),
  );
  // The lines are written for the customer, in the language of customer documents.
  const language = company.customerLanguage;
  const linesOf = (project: (typeof projects)[number]): InvoiceLineDraft[] =>
    project.elevators.map((elevator) => ({
      description: [
        translate(language, "inv.elevatorLine", {
          type: elevatorTypeLabel(elevator.elevatorType, language) ?? translate(language, "inv.elevatorWord"),
          reference: elevator.reference,
        }),
        [elevator.manufacturer, elevator.model].filter(Boolean).join(" "),
        elevator.serialNumber ? translate(language, "inv.elevatorSerial", { serial: elevator.serialNumber }) : null,
      ]
        .filter(Boolean)
        .join(", "),
      quantity: "1",
      unitPrice: elevator.unitPrice ?? "",
      taxRate: STANDARD_VAT_RATE,
    }));
  const initialProjectId = typeof chosen === "string" && projects.some((project) => project.id === chosen) ? chosen : undefined;
  return (
    <Page title={t("meta.newInvoice")} crumbs={[{ label: t("pages.finance.title"), href: "/admin/finance" }]}>
      <FormCard label={t("meta.invoice")} width={1080}>
        <InvoiceForm
          cancelHref={initialProjectId ? `/admin/projects/${initialProjectId}?tab=finance` : "/admin/finance"}
          action={createInvoiceAction}
          customers={customers.map((customer) => ({ value: customer.id, label: customer.name }))}
          projects={projects.map((project) => ({ value: project.id, label: project.name, customerId: project.customerId, lines: linesOf(project) }))}
          initialProjectId={initialProjectId}
        />
      </FormCard>
    </Page>
  );
}
