import { DOCUMENT_CATEGORIES } from "@/domain/document";
import { EXPENSE_CATEGORIES } from "@/domain/money";
import type { listDocuments } from "@/modules/documents";
import type { getProjectFinance } from "@/modules/finance";
import type { listMaterialsOf } from "@/modules/inventory";
import type { getHandover, listMilestones } from "@/modules/projects";
import { ActionDialog } from "@/ui/action-dialog";
import { DocumentForm, HandoverForm, MilestoneForm, NoteForm } from "@/ui/business-forms";
import { DataTable } from "@/ui/data-table";
import { Grid, HStack, Link, MetadataList, MetadataListItem, ProgressBar, Text } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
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
// milestones, materials, finance and handover.

const amount = formatQuantity;
const CURRENCY = "TND";

export function DocumentsPanel({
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
  return (
    <Panel
      title="Documents"
      isRegion
      actions={
        mayUpload ? (
          <ActionDialog label="File a document" icon="add" size="sm" description="A contract, a drawing, a certificate: PDF or image.">
            <DocumentForm action={addDocumentAction.bind(null, target, path)} />
          </ActionDialog>
        ) : null
      }>
      {documents.length === 0 ? (
        <EmptyState compact title="No document yet" description="Contracts, drawings and certificates filed here open for everyone who sees this record." />
      ) : (
        <RecordRows
          label="Documents"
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
                  DOCUMENT_CATEGORIES[document.category as keyof typeof DOCUMENT_CATEGORIES] ?? document.category,
                  document.isPdf ? "PDF" : "Image",
                  `${document.sizeKb} KB`,
                  `${document.uploadedByName}, ${formatDate(document.at)}`,
                ].join(", ")}
              </Text>
            ),
            end: document.mayRemove ? (
              <ButtonForm action={removeDocumentAction.bind(null, document.id, path)} label={`Remove ${document.title}`} shown="Remove" variant="ghost" size="sm" />
            ) : undefined,
          }))}
        />
      )}
    </Panel>
  );
}

export function MilestonesPanel({ projectId, data }: { projectId: string; data: Awaited<ReturnType<typeof listMilestones>> }) {
  return (
    <Panel
      title={data.total > 0 ? `Milestones (${data.done} of ${data.total} done)` : "Milestones"}
      isRegion
      regionLabel="Milestones"
      actions={
        data.mayPlan ? (
          <ActionDialog label="Add a milestone" icon="add" size="sm">
            <MilestoneForm action={addMilestoneAction.bind(null, projectId)} />
          </ActionDialog>
        ) : null
      }>
      {data.total === 0 ? (
        <EmptyState compact title="No milestone yet" description="Name the steps of this project. Its progress is the share of them that is done." />
      ) : (
        <>
          <ProgressBar label="Milestones done" isLabelHidden value={data.done} max={data.total} />
          <RecordRows
            label="Milestones"
            rows={data.milestones.map((milestone) => ({
              id: milestone.id,
              title: <Text>{milestone.title}</Text>,
              detail: (
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={milestone.doneAt ? "milestone.done" : milestone.late ? "milestone.late" : "milestone.open"} />
                  <Text type="supporting" color="secondary">
                    {milestone.doneAt ? `Done on ${formatDate(milestone.doneAt)}` : milestone.dueDate ? `Expected on ${formatDate(milestone.dueDate)}` : "No date"}
                  </Text>
                </HStack>
              ),
              end: data.mayPlan ? (
                <HStack gap={2}>
                  <ButtonForm
                    action={setMilestoneDoneAction.bind(null, projectId, milestone.id, !milestone.doneAt)}
                    label={milestone.doneAt ? `Reopen ${milestone.title}` : `Mark ${milestone.title} as done`}
                    shown={milestone.doneAt ? "Reopen" : "Done"}
                    variant={milestone.doneAt ? "ghost" : "secondary"}
                    size="sm"
                  />
                  {milestone.doneAt ? null : (
                    <ButtonForm action={removeMilestoneAction.bind(null, projectId, milestone.id)} label={`Remove ${milestone.title}`} shown="Remove" variant="ghost" size="sm" />
                  )}
                </HStack>
              ) : undefined,
            }))}
          />
        </>
      )}
    </Panel>
  );
}

export function MaterialsPanel({ materials }: { materials: Awaited<ReturnType<typeof listMaterialsOf>> }) {
  return (
    <Panel title="Materials used" isRegion>
      {materials.length === 0 ? (
        <EmptyState compact title="No material taken yet" description="Stock taken out for this record shows here. It is taken out on the Inventory page." />
      ) : (
        <DataTable
          label="Materials used"
          columns={[
            { key: "item", header: "Item", grow: 2, minWidth: 180 },
            { key: "quantity", header: "Quantity", align: "end", minWidth: 110 },
            { key: "cost", header: "Cost", align: "end", minWidth: 130 },
            { key: "when", header: "When", minWidth: 150 },
          ]}
          rows={materials.map((line) => {
            const quantity = line.quantity.replace("-", "");
            return {
              id: line.id,
              cells: {
                item: line.itemName,
                quantity: `${amount(quantity)} ${line.unit}`,
                cost: line.unitCost ? formatMoney((Number(quantity) * Number(line.unitCost)).toFixed(3), CURRENCY) : "Not known",
                when: formatDateTime(line.at),
              },
            };
          })}
        />
      )}
    </Panel>
  );
}

export function ProjectFinancePanel({ finance }: { finance: NonNullable<Awaited<ReturnType<typeof getProjectFinance>>> }) {
  const figures = finance.figures;
  return (
    <>
      <Grid columns={{ minWidth: 170, max: 4, repeat: "fit" }} gap={4}>
        <KpiCard label="Invoiced, before tax" value={formatMoney(figures?.invoiced ?? "0.000", CURRENCY)} note={`${formatMoney(figures?.received ?? "0.000", CURRENCY)} received`} />
        <KpiCard label="Expenses" value={formatMoney(figures?.expenses ?? "0.000", CURRENCY)} />
        <KpiCard label="Materials" value={formatMoney(figures?.materials ?? "0.000", CURRENCY)} />
        <KpiCard label="Left" value={formatMoney(figures?.margin ?? "0.000", CURRENCY)} note="Invoiced less expenses and materials" />
      </Grid>
      <Panel title="Invoices" isRegion actions={<Link href="/admin/finance/invoices/new">New invoice</Link>}>
        {finance.invoices.length === 0 ? (
          <Text color="secondary">No invoice for this project yet.</Text>
        ) : (
          <RecordRows
            label="Invoices of the project"
            rows={finance.invoices.map((invoice) => ({
              id: invoice.id,
              href: `/admin/finance/invoices/${invoice.id}`,
              title: `${invoice.reference}, ${formatMoney(invoice.total, invoice.currency)}`,
              detail: (
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={`invoice.${invoice.state}`} />
                  <Text type="supporting" color="secondary">
                    {formatDate(invoice.issueDate)}, {formatMoney(invoice.owed, invoice.currency)} still owed
                  </Text>
                </HStack>
              ),
            }))}
          />
        )}
      </Panel>
      <Panel title="Expenses" isRegion actions={<Link href="/admin/finance?tab=expenses">All expenses</Link>}>
        {finance.expenses.length === 0 ? (
          <Text color="secondary">No expense charged to this project yet.</Text>
        ) : (
          <RecordRows
            label="Expenses of the project"
            rows={finance.expenses.map((expense) => ({
              id: expense.id,
              title: `${expense.description}, ${formatMoney(expense.amount, expense.currency)}`,
              detail: (
                <Text type="supporting" color="secondary">
                  {[EXPENSE_CATEGORIES[expense.category as keyof typeof EXPENSE_CATEGORIES] ?? expense.category, expense.supplierName, formatDate(expense.expenseDate), expense.paidOn ? "paid" : "not paid"]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
              ),
            }))}
          />
        )}
      </Panel>
    </>
  );
}

export function HandoverPanel({ projectId, data }: { projectId: string; data: Awaited<ReturnType<typeof getHandover>> }) {
  const { handover } = data;
  if (!handover) {
    return (
      <Panel
        title="Handover"
        isRegion
        actions={
          data.eligible && data.mayRecord ? (
            <ActionDialog container="drawer" label="Record the handover" variant="primary" size="sm" description="Once, when the installation is given to the customer.">
              <HandoverForm action={recordHandoverAction.bind(null, projectId)} />
            </ActionDialog>
          ) : null
        }>
        <Text color="secondary">
          {data.eligible ? "The project is completed. Record the day it was handed over to the customer and the warranty." : "The handover is recorded once the project is completed."}
        </Text>
      </Panel>
    );
  }
  return (
    <>
      <Panel title="Handover" isRegion>
        <MetadataList>
          <MetadataListItem label="Handed over on">{formatDate(handover.handoverDate)}</MetadataListItem>
          <MetadataListItem label="Received by">{[handover.receivedByName, handover.receivedByRole].filter(Boolean).join(", ")}</MetadataListItem>
          <MetadataListItem label="Warranty">
            {handover.warrantyStart || handover.warrantyEnd ? `${formatDate(handover.warrantyStart)} to ${formatDate(handover.warrantyEnd)}` : "Not recorded"}
          </MetadataListItem>
        </MetadataList>
        {handover.notes ? <Text color="secondary">{handover.notes}</Text> : null}
      </Panel>
      <Panel
        title="After-sales"
        isRegion
        actions={
          data.mayRecord ? (
            <ActionDialog label="Add a note" icon="add" size="sm" description="A call, a visit or a claim after the handover.">
              <NoteForm action={addAfterSalesNoteAction.bind(null, projectId)} name="body" label="What happened" button="Add the note" />
            </ActionDialog>
          ) : null
        }>
        {data.notes.length === 0 ? (
          <Text color="secondary">Nothing noted since the handover.</Text>
        ) : (
          <RecordRows
            label="After-sales notes"
            rows={data.notes.map((note) => ({
              id: note.id,
              title: <Text>{note.body}</Text>,
              detail: (
                <Text type="supporting" color="secondary">
                  {note.authorName}, {formatDateTime(note.at)}
                </Text>
              ),
            }))}
          />
        )}
      </Panel>
    </>
  );
}
