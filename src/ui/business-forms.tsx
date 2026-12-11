"use client";

import { useActionState, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Icon } from "@astryxdesign/core/Icon";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { DOCUMENT_CATEGORIES } from "@/domain/document";
import { EXPENSE_CATEGORIES, LINE_ITEMS_MAX, PAYMENT_METHODS, computeInvoice } from "@/domain/money";
import { labelFor, type LabelGroup } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Card, Divider, Grid, HStack, Heading, Text, VStack } from "./ds";
import { formatMoney } from "./format";
import { ICONS } from "./icons";
import { AreaField, CheckField, DateField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

// The forms of milestones, documents, handover, stock and finance. Each one
// opens from a button (ActionDialog) and closes when saved.

const TWO = { minWidth: 220, max: 2, repeat: "fit" } as const;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
// A fixed list as options, each value labelled in the reader's language.
function useOptions() {
  const { locale } = usePreferences();
  return (group: LabelGroup, record: Record<string, string>): Option[] =>
    Object.entries(record).map(([value, label]) => ({ value, label: labelFor(group, value, locale, label) }));
}
const isoToday = () => new Date().toISOString().slice(0, 10);

export function MilestoneForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="title" label={t("form.milestone")} hint={t("form.milestoneHint")} required autoFocus />
        <DateField name="dueDate" label={t("form.expectedOn")} />
        <SubmitButton label={t("form.addMilestone")} />
      </VStack>
    </form>
  );
}

export function DocumentForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const options = useOptions();
  const [files, setFiles] = useState<File[]>([]);
  return (
    <form
      action={(formData) => {
        if (files[0]) formData.append("file", files[0]);
        formAction(formData);
      }}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <FileInput
          label={t("form.file")}
          description={t("form.fileHint")}
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <SelectField name="category" label={t("form.documentKind")} options={options("document", DOCUMENT_CATEGORIES)} defaultValue="technical" required />
        <TextField name="title" label={t("form.title")} hint={t("form.documentTitleHint")} />
        <SubmitButton label={t("form.fileDocument")} />
      </VStack>
    </form>
  );
}

export function HandoverForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <DateField name="handoverDate" label={t("form.handoverDay")} defaultValue={isoToday()} required />
        <Grid columns={TWO} gap={4}>
          <TextField name="receivedByName" label={t("form.receivedBy")} hint={t("form.receivedByHint")} required />
          <TextField name="receivedByRole" label={t("form.theirRole")} />
          <DateField name="warrantyStart" label={t("form.warrantyFrom")} />
          <DateField name="warrantyEnd" label={t("form.warrantyUntil")} />
        </Grid>
        <AreaField name="notes" label={t("common.notes")} hint={t("form.handoverNotesHint")} />
        <Text type="supporting" color="secondary">
          {t("form.handoverWarrantyNote")}
        </Text>
        <SubmitButton label={t("form.recordHandover")} />
      </VStack>
    </form>
  );
}

// One text area and a button: an after-sales note, a reason.
export function NoteForm({ action, name, label, hint, button, variant, optional }: { action: FormAction; name: string; label: string; hint?: string; button: string; variant?: "primary" | "destructive"; optional?: boolean }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name={name} label={label} hint={hint} required={!optional} />
        <SubmitButton label={button} variant={variant ?? "primary"} />
      </VStack>
    </form>
  );
}

export type SupplierValues = { name: string; contactName: string | null; phone: string | null; email: string | null; address: string | null; taxId: string | null; notes: string | null };

export function SupplierForm({ action, supplier }: { action: FormAction; supplier?: SupplierValues }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="name" label={t("form.supplierName")} defaultValue={supplier?.name} required />
          <TextField name="contactName" label={t("form.contactPerson")} defaultValue={supplier?.contactName} />
          <TextField name="phone" label={t("form.phone")} type="tel" defaultValue={supplier?.phone} />
          <TextField name="email" label={t("form.email")} type="email" defaultValue={supplier?.email} />
          <TextField name="address" label={t("form.address")} defaultValue={supplier?.address} />
          <TextField name="taxId" label={t("form.taxNumber")} defaultValue={supplier?.taxId} />
        </Grid>
        <AreaField name="notes" label={t("common.notes")} defaultValue={supplier?.notes} />
        <SubmitButton label={supplier ? t("form.saveSupplier") : t("form.addSupplier")} />
      </VStack>
    </form>
  );
}

export type ItemValues = { sku: string; name: string; unit: string; category: string | null; minQuantity: string; supplierId: string | null };

export function ItemForm({ action, item, suppliers }: { action: FormAction; item?: ItemValues; suppliers: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="name" label={t("form.itemName")} defaultValue={item?.name} required />
          <TextField name="sku" label={t("form.code")} defaultValue={item?.sku} hint={t("form.codeHint")} required />
          <TextField name="unit" label={t("form.unit")} defaultValue={item?.unit ?? t("form.unitDefault")} hint={t("form.unitHint")} />
          <TextField name="category" label={t("form.category")} defaultValue={item?.category} />
          <TextField name="minQuantity" label={t("form.minimum")} inputMode="decimal" defaultValue={item ? Number(item.minQuantity).toString() : "0"} hint={t("form.minimumHint")} />
          {suppliers.length > 0 ? <SelectField name="supplierId" label={t("form.usualSupplier")} options={suppliers} defaultValue={item?.supplierId ?? undefined} placeholder={t("common.none")} /> : null}
        </Grid>
        <SubmitButton label={item ? t("form.saveItem") : t("form.addItem")} />
      </VStack>
    </form>
  );
}

export function LocationForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="name" label={t("form.placeName")} hint={t("form.placeNameHint")} required autoFocus />
        <SubmitButton label={t("form.addPlace")} />
      </VStack>
    </form>
  );
}

type StockOptions = { items: Option[]; locations: Option[] };
const onlyPlace = (locations: Option[]) => (locations.length === 1 ? locations[0].value : undefined);

export function PurchaseForm({ action, suppliers, items, locations }: { action: FormAction; suppliers: Option[] } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="supplierId" label={t("col.supplier")} options={suppliers} required />
          <DateField name="purchaseDate" label={t("form.boughtOn")} defaultValue={isoToday()} required />
          <SelectField name="itemId" label={t("col.item")} options={items} required />
          <SelectField name="locationId" label={t("form.putIn")} options={locations} defaultValue={onlyPlace(locations)} required />
          <TextField name="quantity" label={t("form.quantity")} inputMode="decimal" required />
          <TextField name="unitCost" label={t("form.unitCost")} inputMode="decimal" required />
        </Grid>
        <TextField name="note" label={t("form.note")} hint={t("form.purchaseNoteHint")} />
        <SubmitButton label={t("form.recordPurchase")} />
      </VStack>
    </form>
  );
}

export function IssueForm({ action, items, locations, projects }: { action: FormAction; projects: Option[] } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="itemId" label={t("col.item")} options={items} required />
          <SelectField name="locationId" label={t("form.takenFrom")} options={locations} defaultValue={onlyPlace(locations)} required />
          <TextField name="quantity" label={t("form.quantity")} inputMode="decimal" required />
          <SelectField name="projectId" label={t("form.forProject")} options={projects} placeholder={t("common.none")} />
        </Grid>
        <TextField name="interventionReference" label={t("form.forVisit")} hint={t("form.forVisitHint")} />
        <TextField name="note" label={t("form.note")} />
        <SubmitButton label={t("form.takeOut")} />
      </VStack>
    </form>
  );
}

export function AdjustForm({ action, items, locations }: { action: FormAction } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="itemId" label={t("col.item")} options={items} required />
          <SelectField name="locationId" label={t("form.place")} options={locations} defaultValue={onlyPlace(locations)} required />
        </Grid>
        <TextField name="counted" label={t("form.counted")} inputMode="decimal" hint={t("form.countedHint")} required />
        <AreaField name="note" label={t("form.reason")} required />
        <SubmitButton label={t("form.saveCount")} />
      </VStack>
    </form>
  );
}

export function TransferForm({ action, items, locations }: { action: FormAction } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="itemId" label={t("col.item")} options={items} required />
        <Grid columns={TWO} gap={4}>
          <SelectField name="fromLocationId" label={t("form.from")} options={locations} required />
          <SelectField name="toLocationId" label={t("form.to")} options={locations} required />
        </Grid>
        <TextField name="quantity" label={t("form.quantity")} inputMode="decimal" required />
        <SubmitButton label={t("form.moveStock")} />
      </VStack>
    </form>
  );
}

// Lines of an invoice or a quote, edited as a small table: one header, a row
// per line with its amount, lines added one at a time (up to LINE_ITEMS_MAX,
// what the server reads), and the totals worked out as you type with the same
// arithmetic the server uses. Fields are posted as "line.<n>.<field>".
type LineDraft = { id: number; description: string; quantity: string; unitPrice: string; taxRate: string };
export type InvoiceLineDraft = Omit<LineDraft, "id">;
const AMOUNT = /^\d{1,11}(\.\d{1,3})?$/;
const RATE = /^\d{1,2}(\.\d{1,2})?$/;
// A line counts once it has a description and numbers the server would accept.
const priced = (line: LineDraft) => {
  const quantity = line.quantity.trim() || "1";
  const taxRate = line.taxRate.trim() || "0";
  if (!line.description.trim() || !AMOUNT.test(quantity) || !AMOUNT.test(line.unitPrice.trim()) || !RATE.test(taxRate)) return null;
  return { quantity, unitPrice: line.unitPrice.trim(), taxRate };
};
const blankLine = (id: number): LineDraft => ({ id, description: "", quantity: "1", unitPrice: "", taxRate: "" });

// `kind` only changes the wording (what is invoiced or what is offered).
export function LineItemsEditor({ currency = "TND", initial, kind = "invoice" }: { currency?: string; initial?: Omit<LineDraft, "id">[]; kind?: "invoice" | "quote" }) {
  const { t } = usePreferences();
  const isPhone = useMediaQuery("(max-width: 767px)", false);
  const [lines, setLines] = useState<LineDraft[]>(() => (initial?.length ? initial.map((line, id) => ({ ...line, id })) : [blankLine(0)]));
  const [nextId, setNextId] = useState(() => Math.max(1, initial?.length ?? 0));
  const update = (id: number, field: keyof Omit<LineDraft, "id">) => (value: string) =>
    setLines((all) => all.map((line) => (line.id === id ? { ...line, [field]: value } : line)));
  const add = () => {
    setLines((all) => [...all, blankLine(nextId)]);
    setNextId(nextId + 1);
  };
  const remove = (id: number) => setLines((all) => all.filter((line) => line.id !== id));

  const valid = lines.map(priced);
  const totals = computeInvoice(valid.filter((line) => line !== null));
  const lineAmount = valid.map((line) => (line ? computeInvoice([line]).lines[0].lineTotal : null));
  const money = (amount: string) => formatMoney(amount, currency);
  const ROW = "grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(8.5rem,1.3fr)_2.25rem]";

  return (
    <>
      <VStack gap={3} role="group" aria-label={t("fs.lines")}>
        {!isPhone ? (
          <Grid gap={3} className={ROW}>
            <Text type="supporting" color="secondary">#</Text>
            <Text type="supporting" weight="semibold" color="secondary">{t("inv.description")}</Text>
            <Text type="supporting" weight="semibold" color="secondary">{t("form.quantity")}</Text>
            <Text type="supporting" weight="semibold" color="secondary">{t("form.unitPrice")}</Text>
            <Text type="supporting" weight="semibold" color="secondary">{t("form.taxRate")}</Text>
            <Text type="supporting" weight="semibold" color="secondary" className="text-right">{t("inv.amount")}</Text>
            <Text type="supporting" color="secondary">{" "}</Text>
          </Grid>
        ) : null}
        {lines.map((line, position) => {
          const n = position + 1;
          const name = (field: string) => `line.${position}.${field}`;
          const fields = (
            <>
              <TextField name={name("description")} label={t("inv.lineN", { n })} labelHidden={!isPhone} placeholder={t(kind === "quote" ? "quote.lineHint" : "form.lineHint")} value={line.description} onChange={update(line.id, "description")} required={position === 0} />
              <TextField name={name("quantity")} label={t("form.quantity")} labelHidden={!isPhone} inputMode="decimal" value={line.quantity} onChange={update(line.id, "quantity")} />
              <TextField name={name("unitPrice")} label={t("form.unitPrice")} labelHidden={!isPhone} inputMode="decimal" placeholder="0.000" value={line.unitPrice} onChange={update(line.id, "unitPrice")} />
              <TextField name={name("taxRate")} label={t("form.taxRate")} labelHidden={!isPhone} inputMode="decimal" placeholder="0" value={line.taxRate} onChange={update(line.id, "taxRate")} hint={isPhone ? t("form.taxRateHint") : undefined} />
            </>
          );
          const amountText = (
            <Text weight="semibold" className="tabular-nums text-right whitespace-nowrap">
              {lineAmount[position] ? money(lineAmount[position]) : "—"}
            </Text>
          );
          const removeButton =
            lines.length > 1 ? (
              <Button
                label={t("inv.removeLine", { n })}
                tooltip={t("inv.removeLine", { n })}
                variant="ghost"
                size="sm"
                icon={<Icon icon={ICONS.remove} />}
                isIconOnly
                onClick={() => remove(line.id)}
              />
            ) : null;
          return isPhone ? (
            <Card key={line.id} variant="muted" padding={4}>
              <VStack gap={3}>
                <HStack hAlign="between" vAlign="center">
                  <Text weight="semibold">{t("inv.lineN", { n })}</Text>
                  {removeButton}
                </HStack>
                {fields}
                <HStack hAlign="between" vAlign="center">
                  <Text type="supporting" color="secondary">{t("inv.amount")}</Text>
                  {amountText}
                </HStack>
              </VStack>
            </Card>
          ) : (
            <Grid key={line.id} gap={3} align="center" className={ROW}>
              <Text type="supporting" color="secondary" className="tabular-nums">{n}</Text>
              {fields}
              {amountText}
              {removeButton ?? <Text type="supporting">{" "}</Text>}
            </Grid>
          );
        })}
        {lines.length < LINE_ITEMS_MAX ? (
          <HStack>
            <Button label={t("inv.addLine")} variant="secondary" size="sm" icon={<Icon icon={ICONS.add} />} onClick={add} />
          </HStack>
        ) : null}
      </VStack>

      <HStack hAlign="end">
        <Card variant="muted" padding={4} className="w-full max-w-80">
          <VStack gap={2}>
            <HStack hAlign="between" gap={4}>
              <Text color="secondary">{t("inv.subtotal")}</Text>
              <Text className="tabular-nums">{money(totals.subtotal)}</Text>
            </HStack>
            <HStack hAlign="between" gap={4}>
              <Text color="secondary">{t("inv.tax")}</Text>
              <Text className="tabular-nums">{money(totals.taxTotal)}</Text>
            </HStack>
            <Divider />
            <HStack hAlign="between" gap={4} vAlign="center">
              <Text weight="semibold">{t("inv.total")}</Text>
              <Heading level={4} accessibilityLevel={3} className="tabular-nums">
                {money(totals.total)}
              </Heading>
            </HStack>
            <Text type="supporting" color="secondary">
              {t(kind === "quote" ? "quote.preview" : "inv.preview")}
            </Text>
          </VStack>
        </Card>
      </HStack>
    </>
  );
}

// A new invoice. The projects offered are those of the chosen customer.
// Choosing a project fills the lines from it: one line per elevator, at its
// price (`lines`). `initialProjectId`: opened from a project, already chosen.
export function InvoiceForm({
  action,
  customers,
  projects,
  currency = "TND",
  cancelHref,
  initialProjectId,
}: {
  action: FormAction;
  customers: Option[];
  projects: (Option & { customerId: string; lines?: InvoiceLineDraft[] })[];
  currency?: string;
  cancelHref?: string;
  initialProjectId?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const initial = projects.find((project) => project.value === initialProjectId);
  const [customerId, setCustomerId] = useState(initial?.customerId ?? "");
  const [projectId, setProjectId] = useState(initial?.value ?? "");
  const own = projects.filter((project) => project.customerId === customerId);
  const chosen = own.find((project) => project.value === projectId);
  const projectLines = chosen?.lines?.length ? chosen.lines : undefined;
  const chooseCustomer = (value: string) => {
    setCustomerId(value);
    setProjectId("");
  };

  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("fs.billing")} description={t("fs.billing.desc")}>
            <FieldGrid>
              <SelectField name="customerId" label={t("col.customer")} options={customers} value={customerId} onChange={chooseCustomer} required />
              {own.length > 0 ? (
                <SelectField
                  key={customerId}
                  name="projectId"
                  label={t("col.project")}
                  options={own}
                  placeholder={t("common.none")}
                  value={projectId}
                  onChange={setProjectId}
                  hint={t("inv.projectFillsHint")}
                />
              ) : null}
              <DateField name="issueDate" label={t("form.invoiceDate")} defaultValue={isoToday()} required />
              <DateField name="dueDate" label={t("form.dueOn")} />
            </FieldGrid>
          </FormSection>

          <FormSection title={t("fs.lines")} description={projectLines ? t("inv.linesFromProject") : t("fs.lines.desc")}>
            {/* A new project choice starts the lines again from that project. */}
            <LineItemsEditor key={projectLines ? projectId : "blank"} currency={currency} initial={projectLines} />
          </FormSection>

          <FormSection title={t("form.invoiceNotes")} description={t("fs.invoiceNotes.desc")}>
            <AreaField name="notes" label={t("form.invoiceNotes")} labelHidden />
          </FormSection>
        </FormSections>
        <FormActions note={t("form.invoiceLinesNote")} cancelHref={cancelHref}>
          <SubmitButton label={t("form.saveDraft")} />
        </FormActions>
      </VStack>
    </form>
  );
}

// A new quote (devis): the same customer, project and lines as an invoice,
// with the date it is valid until (30 days by default) instead of a due date.
export function QuoteForm({
  action,
  customers,
  projects,
  currency = "TND",
  cancelHref,
}: {
  action: FormAction;
  customers: Option[];
  projects: (Option & { customerId: string })[];
  currency?: string;
  cancelHref?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const [customerId, setCustomerId] = useState("");
  const own = projects.filter((project) => project.customerId === customerId);
  const [validUntil] = useState(() => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));

  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("quote.fs.customer")} description={t("quote.fs.customerDesc")}>
            <FieldGrid>
              <SelectField name="customerId" label={t("col.customer")} options={customers} value={customerId} onChange={setCustomerId} required />
              {own.length > 0 ? <SelectField key={customerId} name="projectId" label={t("col.project")} options={own} placeholder={t("common.none")} /> : null}
              <DateField name="issueDate" label={t("quote.date")} defaultValue={isoToday()} required />
              <DateField name="validUntil" label={t("quote.validUntil")} defaultValue={validUntil} hint={t("quote.validUntilHint")} />
            </FieldGrid>
          </FormSection>

          <FormSection title={t("fs.lines")} description={t("quote.fs.linesDesc")}>
            <LineItemsEditor currency={currency} kind="quote" />
          </FormSection>

          <FormSection title={t("quote.notes")} description={t("quote.notesDesc")}>
            <AreaField name="notes" label={t("quote.notes")} labelHidden />
          </FormSection>
        </FormSections>
        <FormActions note={t("quote.saveNote")} cancelHref={cancelHref}>
          <SubmitButton label={t("quote.save")} />
        </FormActions>
      </VStack>
    </form>
  );
}

export function PaymentForm({ action, owed }: { action: FormAction; owed: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const options = useOptions();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="amount" label={t("col.amount")} inputMode="decimal" defaultValue={owed} required />
          <DateField name="paidOn" label={t("form.paidOn")} defaultValue={isoToday()} required />
          <SelectField name="method" label={t("form.paidBy")} options={options("payment", PAYMENT_METHODS)} defaultValue="transfer" required />
          <TextField name="reference" label={t("form.reference")} hint={t("form.referenceHint")} />
        </Grid>
        <TextField name="note" label={t("form.note")} />
        <SubmitButton label={t("form.recordPayment")} />
      </VStack>
    </form>
  );
}

export function ExpenseForm({ action, suppliers, projects }: { action: FormAction; suppliers: Option[]; projects: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const options = useOptions();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="description" label={t("form.paidFor")} required />
        <Grid columns={TWO} gap={4}>
          <TextField name="amount" label={t("col.amount")} inputMode="decimal" required />
          <SelectField name="category" label={t("form.category")} options={options("expense", EXPENSE_CATEGORIES)} required />
          <DateField name="expenseDate" label={t("col.date")} defaultValue={isoToday()} required />
          <DateField name="dueDate" label={t("form.payBy")} />
          {suppliers.length > 0 ? <SelectField name="supplierId" label={t("col.supplier")} options={suppliers} placeholder={t("common.none")} /> : null}
          <TextField name="documentNumber" label={t("form.invoiceNumber")} hint={t("form.invoiceNumberHint")} />
          {projects.length > 0 ? <SelectField name="projectId" label={t("form.chargedTo")} options={projects} placeholder={t("form.runningCost")} /> : null}
        </Grid>
        <CheckField name="paid" label={t("form.alreadyPaid")} />
        <SubmitButton label={t("form.recordExpense")} />
      </VStack>
    </form>
  );
}

export function RolePermissionsForm({ action, permissions, held }: { action: FormAction; permissions: { key: string; label: string }[]; held: string[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        {permissions.map((permission) => (
          <CheckField key={permission.key} name={`perm.${permission.key}`} label={permission.label} defaultChecked={held.includes(permission.key)} />
        ))}
        <SubmitButton label={t("form.savePermissions")} />
      </VStack>
    </form>
  );
}
