import type { Metadata } from "next";
import { PAYMENT_METHODS } from "@/domain/money";
import { getTranslator } from "@/i18n/server";
import { getInvoice } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { ActionDialog } from "@/ui/action-dialog";
import { NoteForm, PaymentForm } from "@/ui/business-forms";
import { DataTable, TableRegion } from "@/ui/data-table";
import { HStack, MetadataList, MetadataListItem, ProgressBar, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate, formatMoney, formatQuantity } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../../form-helpers";
import { cancelInvoiceAction, issueInvoiceAction, recordPaymentAction } from "../../actions";

export const metadata: Metadata = { title: "Invoice" };

const amount = formatQuantity;

// One invoice: lifecycle stepper, payment progress bar, totals, lines, and payments.
export default async function InvoicePage({ params }: PageProps<"/admin/finance/invoices/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const invoice = await orNotFound(getInvoice(session.ctx, id));
  const money = (value: string) => formatMoney(value, invoice.currency);
  const open = invoice.status === "issued" && invoice.owed !== "0.000";
  const fr = locale === "fr";

  const totalNum = Number.parseFloat(invoice.total) || 0;
  const paidNum = Number.parseFloat(invoice.paid) || 0;
  const activeStep =
    invoice.state === "paid" ? 3 : invoice.state === "partly_paid" ? 2 : invoice.state === "issued" || invoice.state === "overdue" ? 1 : 0;

  return (
    <Page
      title={invoice.reference}
      crumbs={[{ label: t("pages.finance.title"), href: "/admin/finance" }]}
      actions={
        invoice.mayManage ? (
          <HStack gap={2} wrap="wrap">
            {invoice.status !== "cancelled" && invoice.payments.length === 0 ? (
              <ActionDialog
                label={fr ? "Annuler la facture" : "Cancel invoice"}
                variant="ghost"
                description={fr ? "La facture reste conservée comme annulée." : "The invoice stays on record as cancelled."}>
                <NoteForm
                  action={cancelInvoiceAction.bind(null, invoice.id)}
                  name="reason"
                  label={fr ? "Motif" : "Reason"}
                  button={fr ? "Confirmer l'annulation" : "Cancel the invoice"}
                  variant="destructive"
                />
              </ActionDialog>
            ) : null}
            {invoice.status === "draft" ? (
              <ButtonForm action={issueInvoiceAction.bind(null, invoice.id)} label={fr ? "Émettre la facture" : "Issue invoice"} variant="primary" />
            ) : null}
            {open ? (
              <ActionDialog
                label={fr ? "Enregistrer un paiement" : "Record a payment"}
                variant="primary"
                description={fr ? `Reste dû : ${money(invoice.owed)}.` : `${money(invoice.owed)} is still owed.`}>
                <PaymentForm action={recordPaymentAction.bind(null, invoice.id)} owed={invoice.owed} />
              </ActionDialog>
            ) : null}
          </HStack>
        ) : null
      }>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Invoice state">
        <StatusBadge status={`invoice.${invoice.state}`} />
        {invoice.status === "draft" ? (
          <Text color="secondary">
            {fr ? "Brouillon : vérifiez les montants puis émettez la facture." : "A draft is not owed yet. Check it, then issue it."}
          </Text>
        ) : null}
        {invoice.cancelReason ? <Text color="secondary">{fr ? `Annulée : ${invoice.cancelReason}` : `Cancelled: ${invoice.cancelReason}`}</Text> : null}
      </HStack>

      {invoice.status !== "cancelled" ? (
        <FloorIndicator
          label={t("stepper.invoice.label")}
          activeStep={activeStep}
          steps={[
            { key: "draft", label: t("stepper.invoice.draft") },
            { key: "issued", label: t("stepper.invoice.issued") },
            { key: "partly_paid", label: t("stepper.invoice.partlyPaid") },
            { key: "paid", label: t("stepper.invoice.paid") },
          ]}
        />
      ) : null}

      <Panel title={t("col.invoice")} isRegion>
        <VStack gap={4}>
          {totalNum > 0 && invoice.status !== "draft" ? (
            <VStack gap={1}>
              <HStack hAlign="between" vAlign="center">
                <Text type="supporting" color="secondary">
                  {t("dash.kpi.collected")}
                </Text>
                <Text type="supporting" weight="semibold" className="tabular-nums">
                  {money(invoice.paid)} / {money(invoice.total)}
                </Text>
              </HStack>
              <ProgressBar
                label={t("dash.kpi.collected")}
                isLabelHidden
                value={paidNum}
                max={totalNum}
                variant={invoice.state === "paid" ? "success" : "accent"}
              />
            </VStack>
          ) : null}
          <MetadataList>
            <MetadataListItem label={t("col.customer")}>{invoice.customer.name}</MetadataListItem>
            {invoice.project ? <MetadataListItem label={t("col.project")}>{invoice.project.name}</MetadataListItem> : null}
            <MetadataListItem label={t("col.date")}>{formatDate(invoice.issueDate, locale)}</MetadataListItem>
            <MetadataListItem label={t("col.due")}>{invoice.dueDate ? formatDate(invoice.dueDate, locale) : t("common.notSet")}</MetadataListItem>
            <MetadataListItem label={fr ? "Montant HT" : "Before tax"}>{money(invoice.subtotal)}</MetadataListItem>
            <MetadataListItem label={fr ? "TVA" : "Tax"}>{money(invoice.taxTotal)}</MetadataListItem>
            <MetadataListItem label={t("col.total")}>{money(invoice.total)}</MetadataListItem>
            <MetadataListItem label={fr ? "Payé" : "Paid"}>{money(invoice.paid)}</MetadataListItem>
            <MetadataListItem label={t("col.owed")}>{money(invoice.owed)}</MetadataListItem>
          </MetadataList>
          {invoice.notes ? <Text color="secondary">{invoice.notes}</Text> : null}
        </VStack>
      </Panel>

      <VStack gap={2}>
        <Text type="large" weight="semibold">
          {fr ? "Lignes de facture" : "Lines"}
        </Text>
        <TableRegion label={fr ? "Lignes de facture" : "Invoice lines"}>
          <DataTable
            label="Invoice lines"
            columns={[
              { key: "description", header: "Description", grow: 3, minWidth: 220 },
              { key: "quantity", header: fr ? "Quantité" : "Quantity", align: "end", minWidth: 90 },
              { key: "unitPrice", header: fr ? "Prix unitaire" : "Unit price", align: "end", minWidth: 130 },
              { key: "tax", header: fr ? "TVA" : "Tax", align: "end", minWidth: 80 },
              { key: "total", header: fr ? "Total HT" : "Before tax", align: "end", minWidth: 130 },
            ]}
            rows={invoice.lines.map((line) => ({
              id: line.id,
              cells: {
                description: line.description,
                quantity: amount(line.quantity),
                unitPrice: money(line.unitPrice),
                tax: `${amount(line.taxRate)} %`,
                total: money(line.lineTotal),
              },
            }))}
          />
        </TableRegion>
      </VStack>

      <Panel title={fr ? "Paiements" : "Payments"} isRegion>
        {invoice.payments.length === 0 ? (
          <Text color="secondary">{fr ? "Aucun paiement enregistré." : "No payment recorded."}</Text>
        ) : (
          <RecordRows
            label="Payments"
            rows={invoice.payments.map((payment) => ({
              id: payment.id,
              title: <Text>{money(payment.amount)}</Text>,
              detail: (
                <Text type="supporting" color="secondary">
                  {[
                    formatDate(payment.paidOn, locale),
                    PAYMENT_METHODS[payment.method as keyof typeof PAYMENT_METHODS] ?? payment.method,
                    payment.reference,
                    payment.note,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
              ),
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
