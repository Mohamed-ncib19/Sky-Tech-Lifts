import { labelFor } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { getInvoice, listInvoiceReminders } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { ActionDialog } from "@/ui/action-dialog";
import { NoteForm, PaymentForm } from "@/ui/business-forms";
import { DataTable } from "@/ui/data-table";
import { Button, HStack, MetadataList, MetadataListItem, ProgressBar, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate, formatMoney, formatQuantity } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../../form-helpers";
import { cancelInvoiceAction, issueInvoiceAction, recordPaymentAction } from "../../actions";
import { sendReminderAction } from "../../quote-actions";

export const generateMetadata = pageTitle("meta.invoice");

const amount = formatQuantity;

// One invoice: lifecycle stepper, payment progress bar, totals, lines, and payments.
export default async function InvoicePage({ params }: PageProps<"/admin/finance/invoices/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const [invoice, reminders] = await orNotFound(Promise.all([getInvoice(session.ctx, id), listInvoiceReminders(session.ctx, id)]));
  const money = (value: string) => formatMoney(value, invoice.currency);
  const open = invoice.status === "issued" && invoice.owed !== "0.000";

  const totalNum = Number.parseFloat(invoice.total) || 0;
  const paidNum = Number.parseFloat(invoice.paid) || 0;
  const activeStep =
    invoice.state === "paid" ? 3 : invoice.state === "partly_paid" ? 2 : invoice.state === "issued" || invoice.state === "overdue" ? 1 : 0;

  return (
    <Page
      title={invoice.reference}
      crumbs={[{ label: t("pages.finance.title"), href: "/admin/finance" }]}
      actions={
        <HStack gap={2} wrap="wrap">
          <Button label={t("inv.pdf")} href={`/admin/finance/invoices/${invoice.id}/pdf?download`} variant="secondary" />
          {invoice.mayManage ? (
          <>
            {invoice.status !== "cancelled" && invoice.payments.length === 0 ? (
              <ActionDialog
                label={t("inv.cancel")}
                variant="ghost"
                description={t("inv.cancelDesc")}>
                <NoteForm
                  action={cancelInvoiceAction.bind(null, invoice.id)}
                  name="reason"
                  label={t("form.reason")}
                  button={t("inv.cancelConfirm")}
                  variant="destructive"
                />
              </ActionDialog>
            ) : null}
            {invoice.status === "draft" ? (
              <ButtonForm action={issueInvoiceAction.bind(null, invoice.id)} label={t("inv.issue")} variant="primary" />
            ) : null}
            {open ? (
              <ActionDialog
                label={t("inv.recordPayment")}
                variant="primary"
                description={t("inv.stillOwed", { amount: money(invoice.owed) })}>
                <PaymentForm action={recordPaymentAction.bind(null, invoice.id)} owed={invoice.owed} />
              </ActionDialog>
            ) : null}
            {open ? <ButtonForm action={sendReminderAction.bind(null, invoice.id)} label={t("remind.send")} variant="secondary" /> : null}
          </>
          ) : null}
        </HStack>
      }
      meta={
        <>
          <StatusBadge status={`invoice.${invoice.state}`} />
          <Text color="secondary">{invoice.customer.name}</Text>
          {invoice.status === "draft" ? <Text color="secondary">{t("inv.draftNote")}</Text> : null}
          {invoice.cancelReason ? <Text color="secondary">{t("inv.cancelled", { reason: invoice.cancelReason })}</Text> : null}
        </>
      }>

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
            <MetadataListItem label={t("inv.beforeTax")}>{money(invoice.subtotal)}</MetadataListItem>
            <MetadataListItem label={t("inv.tax")}>{money(invoice.taxTotal)}</MetadataListItem>
            <MetadataListItem label={t("col.total")}>{money(invoice.total)}</MetadataListItem>
            <MetadataListItem label={t("inv.paidLabel")}>{money(invoice.paid)}</MetadataListItem>
            <MetadataListItem label={t("col.owed")}>{money(invoice.owed)}</MetadataListItem>
          </MetadataList>
          {invoice.notes ? <Text color="secondary">{invoice.notes}</Text> : null}
        </VStack>
      </Panel>

      <Panel title={t("inv.lines")} isRegion flush>
          <DataTable
            label={t("inv.lines")}
            columns={[
              { key: "description", header: t("project.description"), grow: 3, minWidth: 220 },
              { key: "quantity", header: t("form.quantity"), align: "end", minWidth: 90 },
              { key: "unitPrice", header: t("form.unitPrice"), align: "end", minWidth: 130 },
              { key: "tax", header: t("inv.tax"), align: "end", minWidth: 80 },
              { key: "total", header: t("inv.beforeTax"), align: "end", minWidth: 130 },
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
      </Panel>

      {reminders.length > 0 || open ? (
        <Panel title={t("remind.title")} isRegion>
          {reminders.length === 0 ? (
            <Text color="secondary">{t("remind.none")}</Text>
          ) : (
            <RecordRows
              label={t("remind.title")}
              rows={reminders.map((reminder) => ({
                id: reminder.id,
                title: <Text>{t(`remind.kind.${reminder.kind}` as "remind.kind.manual")}</Text>,
                detail: (
                  <Text type="supporting" color="secondary">
                    {[
                      formatDate(reminder.createdAt, locale),
                      reminder.toEmail,
                      reminder.toPhone ? `WhatsApp +${reminder.toPhone}` : null,
                      reminder.sentBy ? reminder.sentBy.employeeProfile?.fullName ?? reminder.sentBy.email : t("remind.automatic"),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </Text>
                ),
              }))}
            />
          )}
        </Panel>
      ) : null}

      <Panel title={t("inv.payments")} isRegion>
        {invoice.payments.length === 0 ? (
          <Text color="secondary">{t("inv.noPayments")}</Text>
        ) : (
          <RecordRows
            label={t("inv.payments")}
            rows={invoice.payments.map((payment) => ({
              id: payment.id,
              title: <Text>{money(payment.amount)}</Text>,
              detail: (
                <Text type="supporting" color="secondary">
                  {[
                    formatDate(payment.paidOn, locale),
                    labelFor("payment", payment.method, locale),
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
