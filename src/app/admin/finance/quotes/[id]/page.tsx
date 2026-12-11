import { getTranslator, pageTitle } from "@/i18n/server";
import { getQuote } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { ActionDialog } from "@/ui/action-dialog";
import { NoteForm } from "@/ui/business-forms";
import { DataTable } from "@/ui/data-table";
import { Banner, Button, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate, formatMoney, formatQuantity } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../../form-helpers";
import { acceptQuoteAction, cancelQuoteAction, declineQuoteAction, invoiceFromQuoteAction, sendQuoteAction } from "../../quote-actions";

export const generateMetadata = pageTitle("quote.one");

// One quote: where it stands (written, sent, answered, invoiced), its lines
// and totals, the PDF to send, and the one next step.
export default async function QuotePage({ params }: PageProps<"/admin/finance/quotes/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const quote = await orNotFound(getQuote(session.ctx, id));
  const money = (value: string) => formatMoney(value, quote.currency);
  const open = quote.status === "draft" || quote.status === "sent";
  const step = quote.invoice ? 3 : quote.status === "accepted" ? 2 : quote.status === "sent" ? 1 : 0;

  return (
    <Page
      title={quote.reference}
      crumbs={[{ label: t("pages.finance.title"), href: "/admin/finance?tab=quotes" }]}
      actions={
        <HStack gap={2} wrap="wrap">
          <Button label={t("quote.pdf")} href={`/admin/finance/quotes/${quote.id}/pdf?download`} variant="secondary" />
          {quote.mayManage && open ? (
            <>
              <ActionDialog label={t("quote.cancel")} variant="ghost" description={t("quote.cancelDesc")}>
                <NoteForm action={cancelQuoteAction.bind(null, quote.id)} name="reason" label={t("form.reason")} button={t("quote.cancelConfirm")} variant="destructive" />
              </ActionDialog>
              <ActionDialog label={t("quote.decline")} variant="secondary" description={t("quote.declineDesc")}>
                <NoteForm action={declineQuoteAction.bind(null, quote.id)} name="note" label={t("quote.answerNote")} button={t("quote.declineConfirm")} variant="destructive" optional />
              </ActionDialog>
              {quote.status === "draft" ? <ButtonForm action={sendQuoteAction.bind(null, quote.id)} label={t("quote.markSent")} variant="secondary" /> : null}
              <ActionDialog label={t("quote.accept")} variant="primary" description={t("quote.acceptDesc")}>
                <NoteForm action={acceptQuoteAction.bind(null, quote.id)} name="note" label={t("quote.answerNote")} button={t("quote.acceptConfirm")} optional />
              </ActionDialog>
            </>
          ) : null}
          {quote.mayManage && quote.status === "accepted" && !quote.invoice ? (
            <ButtonForm action={invoiceFromQuoteAction.bind(null, quote.id)} label={t("quote.toInvoice")} variant="primary" />
          ) : null}
        </HStack>
      }
      meta={
        <>
          <StatusBadge status={`quote.${quote.state}`} />
          <Text color="secondary">{quote.customer.name}</Text>
          {quote.validUntil ? <Text color="secondary">{t("quote.validPrefix", { date: formatDate(quote.validUntil, locale) })}</Text> : null}
        </>
      }>
      {quote.status === "declined" || quote.status === "cancelled" ? (
        <Banner
          status="warning"
          title={quote.status === "declined" ? t("quote.declinedTitle") : t("quote.cancelledTitle")}
          description={quote.decisionNote ?? undefined}
        />
      ) : (
        <FloorIndicator
          label={t("quote.stepper")}
          activeStep={step}
          steps={[
            { key: "draft", label: t("quote.step.draft") },
            { key: "sent", label: t("quote.step.sent") },
            { key: "accepted", label: t("quote.step.accepted") },
            { key: "invoiced", label: t("quote.step.invoiced") },
          ]}
        />
      )}
      {quote.state === "expired" ? <Banner status="warning" title={t("quote.expiredTitle")} description={t("quote.expiredDesc")} /> : null}
      {quote.status === "accepted" && !quote.invoice ? <Banner status="info" title={t("quote.acceptedTitle")} description={t("quote.acceptedDesc")} /> : null}

      <Panel title={t("quote.one")} isRegion>
        <VStack gap={4}>
          <MetadataList>
            <MetadataListItem label={t("col.customer")}>
              <Link href={`/admin/customers/${quote.customer.id}`}>{quote.customer.name}</Link>
            </MetadataListItem>
            {quote.project ? <MetadataListItem label={t("col.project")}>{quote.project.name}</MetadataListItem> : null}
            <MetadataListItem label={t("quote.date")}>{formatDate(quote.issueDate, locale)}</MetadataListItem>
            <MetadataListItem label={t("quote.validUntil")}>{quote.validUntil ? formatDate(quote.validUntil, locale) : t("common.notSet")}</MetadataListItem>
            {quote.sentAt ? <MetadataListItem label={t("quote.sentOn")}>{formatDate(quote.sentAt, locale)}</MetadataListItem> : null}
            {quote.decidedAt ? <MetadataListItem label={t("quote.answeredOn")}>{formatDate(quote.decidedAt, locale)}</MetadataListItem> : null}
            {quote.invoice ? (
              <MetadataListItem label={t("col.invoice")}>
                <Link href={`/admin/finance/invoices/${quote.invoice.id}`}>{quote.invoice.reference}</Link>
              </MetadataListItem>
            ) : null}
            <MetadataListItem label={t("inv.beforeTax")}>{money(quote.subtotal)}</MetadataListItem>
            <MetadataListItem label={t("inv.tax")}>{money(quote.taxTotal)}</MetadataListItem>
            <MetadataListItem label={t("col.total")}>{money(quote.total)}</MetadataListItem>
          </MetadataList>
          {quote.notes ? <Text color="secondary">{quote.notes}</Text> : null}
          {quote.decisionNote && quote.status === "accepted" ? <Text color="secondary">{quote.decisionNote}</Text> : null}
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
          rows={quote.lines.map((line) => ({
            id: line.id,
            cells: {
              description: line.description,
              quantity: formatQuantity(line.quantity),
              unitPrice: money(line.unitPrice),
              tax: `${formatQuantity(line.taxRate)} %`,
              total: money(line.lineTotal),
            },
          }))}
        />
      </Panel>
    </Page>
  );
}
