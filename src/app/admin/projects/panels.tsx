import { DOCUMENT_CATEGORIES } from "@/domain/document";
import { EXPENSE_CATEGORIES } from "@/domain/money";
import { labelFor } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import type { listDocuments } from "@/modules/documents";
import type { getProjectFinance } from "@/modules/finance";
import type { listMaterialsOf } from "@/modules/inventory";
import type { getHandover, listMilestones } from "@/modules/projects";
import { ActionDialog } from "@/ui/action-dialog";
import { DocumentForm, HandoverForm, MilestoneForm, NoteForm } from "@/ui/business-forms";
import { DataTable } from "@/ui/data-table";
import { Grid, HStack, Link, MetadataList, MetadataListItem, ProgressBar, Text, VStack } from "@/ui/ds";
import { ButtonForm, ConfirmAction } from "@/ui/fields";
import { formatDate, formatDateTime, formatMoney, formatQuantity } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import {
  addAfterSalesNoteAction,
  addDocumentAction,
  addMilestoneAction,
  recordHandoverAction,
  removeDocumentAction,
  removeMilestoneAction,
  setMilestoneDoneAction,
} from "./extra-actions";

// Parts shared by the project page and the elevator page: documents,
// milestones, materials, finance and handover. Each reads the language itself.

const amount = formatQuantity;
const CURRENCY = "TND";

export async function DocumentsPanel({
  documents,
  mayUpload,
  target,
  path,
}: {
  documents: Awaited<ReturnType<typeof listDocuments>>;
  mayUpload: boolean;
  target: { projectId?: string; elevatorId?: string };
  path: string;
}) {
  const { locale, t } = await getTranslator();
  return (
    <Panel
      title={t("ui.documents")}
      isRegion
      actions={
        mayUpload ? (
          <ActionDialog label={t("doc.add")} icon="add" size="sm" description={t("doc.addDesc")}>
            <DocumentForm action={addDocumentAction.bind(null, target, path)} />
          </ActionDialog>
        ) : null
      }>
      {documents.length === 0 ? (
        <EmptyState compact title={t("doc.emptyTitle")} description={t("doc.emptyDesc")} />
      ) : (
        <RecordRows
          label={t("ui.documents")}
          rows={documents.map((document) => ({
            id: document.id,
            title: (
              <Link href={`/api/files/${document.fileId}`} isExternalLink>
                {document.title}
              </Link>
            ),
            detail: (
              <Text type="supporting" color="secondary">
                {[
                  labelFor("document", document.category, locale, DOCUMENT_CATEGORIES[document.category as keyof typeof DOCUMENT_CATEGORIES]),
                  document.isPdf ? t("ui.pdf") : t("ui.image"),
                  t("ui.sizeKb", { size: document.sizeKb }),
                  `${document.uploadedByName}, ${formatDate(document.at, locale)}`,
                ].join(" · ")}
              </Text>
            ),
            end: document.mayRemove ? (
              <ConfirmAction
                action={removeDocumentAction.bind(null, document.id, path)}
                label={t("ui.remove", { name: document.title })}
                shown={t("common.remove")}
                description={t("doc.removeDesc")}
                confirm={t("doc.removeConfirm")}
                variant="ghost"
                size="sm"
              />
            ) : undefined,
          }))}
        />
      )}
    </Panel>
  );
}

export async function MilestonesPanel({ projectId, data }: { projectId: string; data: Awaited<ReturnType<typeof listMilestones>> }) {
  const { locale, t } = await getTranslator();
  return (
    <Panel
      title={data.total > 0 ? t("milestone.titleCount", { done: data.done, total: data.total }) : t("project.tab.milestones")}
      isRegion
      regionLabel={t("project.tab.milestones")}
      actions={
        data.mayPlan ? (
          <ActionDialog label={t("milestone.add")} icon="add" size="sm">
            <MilestoneForm action={addMilestoneAction.bind(null, projectId)} />
          </ActionDialog>
        ) : null
      }>
      {data.total === 0 ? (
        <EmptyState compact title={t("milestone.emptyTitle")} description={t("milestone.emptyDesc")} />
      ) : (
        <VStack gap={3}>
          <ProgressBar label={t("milestone.done")} isLabelHidden value={data.done} max={data.total} />
          <RecordRows
            label={t("project.tab.milestones")}
            rows={data.milestones.map((milestone) => ({
              id: milestone.id,
              title: <Text weight="semibold">{milestone.title}</Text>,
              detail: (
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={milestone.doneAt ? "milestone.done" : milestone.late ? "milestone.late" : "milestone.open"} />
                  <Text type="supporting" color="secondary">
                    {milestone.doneAt
                      ? t("milestone.doneOn", { date: formatDate(milestone.doneAt, locale) })
                      : milestone.dueDate
                        ? t("milestone.expectedOn", { date: formatDate(milestone.dueDate, locale) })
                        : t("milestone.noDate")}
                  </Text>
                </HStack>
              ),
              end: data.mayPlan ? (
                <HStack gap={1}>
                  <ButtonForm
                    action={setMilestoneDoneAction.bind(null, projectId, milestone.id, !milestone.doneAt)}
                    label={milestone.doneAt ? t("milestone.reopenNamed", { name: milestone.title }) : t("milestone.doneNamed", { name: milestone.title })}
                    shown={milestone.doneAt ? t("milestone.reopen") : t("milestone.markDone")}
                    variant={milestone.doneAt ? "ghost" : "secondary"}
                    size="sm"
                  />
                  {milestone.doneAt ? null : (
                    <ConfirmAction
                      action={removeMilestoneAction.bind(null, projectId, milestone.id)}
                      label={t("ui.remove", { name: milestone.title })}
                      shown={t("common.remove")}
                      description={t("milestone.removeDesc")}
                      confirm={t("milestone.removeConfirm")}
                      variant="ghost"
                      size="sm"
                    />
                  )}
                </HStack>
              ) : undefined,
            }))}
          />
        </VStack>
      )}
    </Panel>
  );
}

export async function MaterialsPanel({ materials }: { materials: Awaited<ReturnType<typeof listMaterialsOf>> }) {
  const { locale, t } = await getTranslator();
  return (
    <Panel title={t("material.title")} isRegion flush={materials.length > 0}>
      {materials.length === 0 ? (
        <EmptyState compact title={t("material.emptyTitle")} description={t("material.emptyDesc")} />
      ) : (
        <DataTable
          label={t("material.title")}
          columns={[
            { key: "item", header: t("col.item"), grow: 2, minWidth: 180 },
            { key: "quantity", header: t("material.quantity"), align: "end", minWidth: 110 },
            { key: "cost", header: t("material.cost"), align: "end", minWidth: 130 },
            { key: "when", header: t("col.when"), minWidth: 150 },
          ]}
          rows={materials.map((line) => {
            const quantity = line.quantity.replace("-", "");
            return {
              id: line.id,
              cells: {
                item: line.itemName,
                quantity: `${amount(quantity)} ${line.unit}`,
                cost: line.unitCost ? formatMoney((Number(quantity) * Number(line.unitCost)).toFixed(3), CURRENCY) : t("material.costUnknown"),
                when: formatDateTime(line.at, locale),
              },
            };
          })}
        />
      )}
    </Panel>
  );
}

// `mayInvoice`: a link to a new invoice of this project, its lines taken from the elevators.
export async function ProjectFinancePanel({
  finance,
  projectId,
  mayInvoice,
}: {
  finance: NonNullable<Awaited<ReturnType<typeof getProjectFinance>>>;
  projectId: string;
  mayInvoice: boolean;
}) {
  const { locale, t } = await getTranslator();
  const figures = finance.figures;
  const money = (value: string | undefined) => formatMoney(value ?? "0.000", CURRENCY);
  const margin = figures?.margin ?? "0.000";
  return (
    <VStack gap={5}>
      <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
        <KpiCard label={t("projectFinance.invoiced")} value={money(figures?.invoiced)} note={t("projectFinance.received", { amount: money(figures?.received) })} />
        <KpiCard label={t("dash.kpi.expenses")} value={money(figures?.expenses)} />
        <KpiCard label={t("col.materials")} value={money(figures?.materials)} />
        <KpiCard
          label={t("projectFinance.left")}
          value={money(margin)}
          note={t("projectFinance.leftNote")}
          tone={margin.startsWith("-") ? "error" : "default"}
        />
      </Grid>
      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
        <Panel
          title={t("pages.finance.tabInvoices")}
          isRegion
          actions={mayInvoice ? <Link href={`/admin/finance/invoices/new?project=${projectId}`}>{t("project.makeInvoice")}</Link> : undefined}>
          {finance.invoices.length === 0 ? (
            <Text color="secondary">{t("projectFinance.noInvoice")}</Text>
          ) : (
            <RecordRows
              label={t("projectFinance.invoicesLabel")}
              rows={finance.invoices.map((invoice) => ({
                id: invoice.id,
                href: `/admin/finance/invoices/${invoice.id}`,
                title: (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text weight="semibold" className="font-condensed tabular-nums">
                      {invoice.reference}
                    </Text>
                    <Text className="tabular-nums">{formatMoney(invoice.total, invoice.currency)}</Text>
                  </HStack>
                ),
                detail: (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusBadge status={`invoice.${invoice.state}`} />
                    <Text type="supporting" color="secondary" className="tabular-nums">
                      {formatDate(invoice.issueDate, locale)} · {t("projectFinance.owed", { amount: formatMoney(invoice.owed, invoice.currency) })}
                    </Text>
                  </HStack>
                ),
              }))}
            />
          )}
        </Panel>
        <Panel title={t("pages.finance.tabExpenses")} isRegion actions={<Link href="/admin/finance?tab=expenses">{t("projectFinance.allExpenses")}</Link>}>
          {finance.expenses.length === 0 ? (
            <Text color="secondary">{t("projectFinance.noExpense")}</Text>
          ) : (
            <RecordRows
              label={t("projectFinance.expensesLabel")}
              rows={finance.expenses.map((expense) => ({
                id: expense.id,
                title: `${expense.description}, ${formatMoney(expense.amount, expense.currency)}`,
                detail: (
                  <Text type="supporting" color="secondary">
                    {[
                      labelFor("expense", expense.category, locale, EXPENSE_CATEGORIES[expense.category as keyof typeof EXPENSE_CATEGORIES]),
                      expense.supplierName,
                      formatDate(expense.expenseDate, locale),
                      expense.paidOn ? t("ui.paid") : t("ui.notPaid"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ),
              }))}
            />
          )}
        </Panel>
      </Grid>
    </VStack>
  );
}

export async function HandoverPanel({ projectId, data }: { projectId: string; data: Awaited<ReturnType<typeof getHandover>> }) {
  const { locale, t } = await getTranslator();
  const { handover } = data;
  if (!handover) {
    return (
      <Panel
        title={t("project.tab.handover")}
        isRegion
        actions={
          data.eligible && data.mayRecord ? (
            <ActionDialog container="drawer" label={t("handover.record")} variant="primary" size="sm" description={t("handover.recordDesc")}>
              <HandoverForm action={recordHandoverAction.bind(null, projectId)} />
            </ActionDialog>
          ) : null
        }>
        <Text color="secondary">{data.eligible ? t("handover.ready") : t("handover.notYet")}</Text>
      </Panel>
    );
  }
  return (
    <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
      <Panel title={t("project.tab.handover")} isRegion>
        <MetadataList>
          <MetadataListItem label={t("handover.on")}>{formatDate(handover.handoverDate, locale)}</MetadataListItem>
          <MetadataListItem label={t("handover.by")}>
            {[handover.receivedByName, handover.receivedByRole].filter(Boolean).join(", ") || t("common.notRecorded")}
          </MetadataListItem>
          <MetadataListItem label={t("handover.warranty")}>
            {handover.warrantyStart || handover.warrantyEnd
              ? t("ui.dateRange", { from: formatDate(handover.warrantyStart, locale), to: formatDate(handover.warrantyEnd, locale) })
              : t("common.notRecorded")}
          </MetadataListItem>
        </MetadataList>
        {handover.notes ? <Text color="secondary">{handover.notes}</Text> : null}
      </Panel>
      <Panel
        title={t("handover.afterSales")}
        isRegion
        actions={
          data.mayRecord ? (
            <ActionDialog label={t("handover.addNote")} icon="add" size="sm" description={t("handover.addNoteDesc")}>
              <NoteForm action={addAfterSalesNoteAction.bind(null, projectId)} name="body" label={t("handover.whatHappened")} button={t("handover.addNoteButton")} />
            </ActionDialog>
          ) : null
        }>
        {data.notes.length === 0 ? (
          <Text color="secondary">{t("handover.noNotes")}</Text>
        ) : (
          <RecordRows
            label={t("handover.afterSales")}
            rows={data.notes.map((note) => ({
              id: note.id,
              title: <Text>{note.body}</Text>,
              detail: (
                <Text type="supporting" color="secondary">
                  {note.authorName}, {formatDateTime(note.at, locale)}
                </Text>
              ),
            }))}
          />
        )}
      </Panel>
    </Grid>
  );
}
