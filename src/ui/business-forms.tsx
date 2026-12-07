"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { DOCUMENT_CATEGORIES } from "@/domain/document";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/domain/money";
import { Grid, Text, VStack } from "./ds";
import { AreaField, CheckField, DateField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

// The forms of milestones, documents, handover, stock and finance. Each one
// opens from a button (ActionDialog) and closes when saved.

const TWO = { minWidth: 220, max: 2, repeat: "fit" } as const;
const THREE = { minWidth: 160, max: 3, repeat: "fit" } as const;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const options = (record: Record<string, string>): Option[] => Object.entries(record).map(([value, label]) => ({ value, label }));
const isoToday = () => new Date().toISOString().slice(0, 10);
const isoDay = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : undefined);

export function MilestoneForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="title" label="Milestone" hint="For example: Shaft ready, Cabin delivered." required autoFocus />
        <DateField name="dueDate" label="Expected on" />
        <SubmitButton label="Add milestone" />
      </VStack>
    </form>
  );
}

export function DocumentForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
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
          label="File"
          description="PDF or image (JPEG, PNG, WebP), up to 15 MB."
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <SelectField name="category" label="Kind of document" options={options(DOCUMENT_CATEGORIES)} defaultValue="technical" required />
        <TextField name="title" label="Title" hint="Optional. The file name is used when empty." />
        <SubmitButton label="File the document" />
      </VStack>
    </form>
  );
}

export type ElevatorProfileValues = {
  serialNumber: string | null;
  elevatorType: string | null;
  manufacturer: string | null;
  model: string | null;
  capacityKg: number | null;
  capacityPassengers: number | null;
  floorsServed: number | null;
  speedMps: string | null;
  installationDate: Date | null;
  warrantyStart: Date | null;
  warrantyEnd: Date | null;
  specifications: { name: string; value: string }[];
};

export function ElevatorProfileForm({ action, elevator }: { action: FormAction; elevator: ElevatorProfileValues }) {
  const [state, formAction] = useActionState(action, undefined);
  const number = (value: number | null) => (value === null ? undefined : String(value));
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="elevatorType" label="Type" defaultValue={elevator.elevatorType} hint="Passenger, freight, panoramic…" />
          <TextField name="serialNumber" label="Serial number" defaultValue={elevator.serialNumber} />
          <TextField name="manufacturer" label="Make" defaultValue={elevator.manufacturer} />
          <TextField name="model" label="Model" defaultValue={elevator.model} />
        </Grid>
        <Grid columns={THREE} gap={4}>
          <TextField name="capacityKg" label="Capacity (kg)" inputMode="numeric" defaultValue={number(elevator.capacityKg)} />
          <TextField name="capacityPassengers" label="Passengers" inputMode="numeric" defaultValue={number(elevator.capacityPassengers)} />
          <TextField name="floorsServed" label="Floors served" inputMode="numeric" defaultValue={number(elevator.floorsServed)} />
          <TextField name="speedMps" label="Speed (m/s)" inputMode="decimal" defaultValue={elevator.speedMps} />
          <DateField name="installationDate" label="Installed on" defaultValue={isoDay(elevator.installationDate)} />
        </Grid>
        <Grid columns={TWO} gap={4}>
          <DateField name="warrantyStart" label="Warranty from" defaultValue={isoDay(elevator.warrantyStart)} />
          <DateField name="warrantyEnd" label="Warranty until" defaultValue={isoDay(elevator.warrantyEnd)} />
        </Grid>
        <AreaField
          name="specifications"
          label="Other specifications"
          hint="One per line, as name: value. For example Door type: Automatic, centre opening."
          defaultValue={elevator.specifications.map((line) => `${line.name}: ${line.value}`).join("\n")}
        />
        <SubmitButton label="Save profile" />
      </VStack>
    </form>
  );
}

export function HandoverForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <DateField name="handoverDate" label="Day of the handover" defaultValue={isoToday()} required />
        <Grid columns={TWO} gap={4}>
          <TextField name="receivedByName" label="Received by" hint="The person of the customer who took the installation over." required />
          <TextField name="receivedByRole" label="Their role" />
          <DateField name="warrantyStart" label="Warranty from" />
          <DateField name="warrantyEnd" label="Warranty until" />
        </Grid>
        <AreaField name="notes" label="Notes" hint="Keys, manuals and anything agreed at the handover." />
        <Text type="supporting" color="secondary">
          The warranty dates are also written on the elevators of the project.
        </Text>
        <SubmitButton label="Record the handover" />
      </VStack>
    </form>
  );
}

// One text area and a button: an after-sales note, a reason.
export function NoteForm({ action, name, label, hint, button, variant }: { action: FormAction; name: string; label: string; hint?: string; button: string; variant?: "primary" | "destructive" }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name={name} label={label} hint={hint} required />
        <SubmitButton label={button} variant={variant ?? "primary"} />
      </VStack>
    </form>
  );
}

export type SupplierValues = { name: string; contactName: string | null; phone: string | null; email: string | null; address: string | null; taxId: string | null; notes: string | null };

export function SupplierForm({ action, supplier }: { action: FormAction; supplier?: SupplierValues }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="name" label="Supplier name" defaultValue={supplier?.name} required />
          <TextField name="contactName" label="Contact person" defaultValue={supplier?.contactName} />
          <TextField name="phone" label="Phone" type="tel" defaultValue={supplier?.phone} />
          <TextField name="email" label="Email" type="email" defaultValue={supplier?.email} />
          <TextField name="address" label="Address" defaultValue={supplier?.address} />
          <TextField name="taxId" label="Tax number" defaultValue={supplier?.taxId} />
        </Grid>
        <AreaField name="notes" label="Notes" defaultValue={supplier?.notes} />
        <SubmitButton label={supplier ? "Save supplier" : "Add supplier"} />
      </VStack>
    </form>
  );
}

export type ItemValues = { sku: string; name: string; unit: string; category: string | null; minQuantity: string; supplierId: string | null };

export function ItemForm({ action, item, suppliers }: { action: FormAction; item?: ItemValues; suppliers: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="name" label="Item name" defaultValue={item?.name} required />
          <TextField name="sku" label="Code" defaultValue={item?.sku} hint="Your own reference for this item." required />
          <TextField name="unit" label="Unit" defaultValue={item?.unit ?? "piece"} hint="piece, metre, litre…" />
          <TextField name="category" label="Category" defaultValue={item?.category} />
          <TextField name="minQuantity" label="Minimum to keep" inputMode="decimal" defaultValue={item ? Number(item.minQuantity).toString() : "0"} hint="Below this the item shows as low." />
          {suppliers.length > 0 ? <SelectField name="supplierId" label="Usual supplier" options={suppliers} defaultValue={item?.supplierId ?? undefined} placeholder="None" /> : null}
        </Grid>
        <SubmitButton label={item ? "Save item" : "Add item"} />
      </VStack>
    </form>
  );
}

export function LocationForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="name" label="Name of the place" hint="A warehouse, a van, a site store." required autoFocus />
        <SubmitButton label="Add place" />
      </VStack>
    </form>
  );
}

type StockOptions = { items: Option[]; locations: Option[] };
const onlyPlace = (locations: Option[]) => (locations.length === 1 ? locations[0].value : undefined);

export function PurchaseForm({ action, suppliers, items, locations }: { action: FormAction; suppliers: Option[] } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="supplierId" label="Supplier" options={suppliers} required />
          <DateField name="purchaseDate" label="Bought on" defaultValue={isoToday()} required />
          <SelectField name="itemId" label="Item" options={items} required />
          <SelectField name="locationId" label="Put in" options={locations} defaultValue={onlyPlace(locations)} required />
          <TextField name="quantity" label="Quantity" inputMode="decimal" required />
          <TextField name="unitCost" label="Cost per unit" inputMode="decimal" required />
        </Grid>
        <TextField name="note" label="Note" hint="Optional. For example the supplier's delivery note number." />
        <SubmitButton label="Record the purchase" />
      </VStack>
    </form>
  );
}

export function IssueForm({ action, items, locations, projects }: { action: FormAction; projects: Option[] } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="itemId" label="Item" options={items} required />
          <SelectField name="locationId" label="Taken from" options={locations} defaultValue={onlyPlace(locations)} required />
          <TextField name="quantity" label="Quantity" inputMode="decimal" required />
          <SelectField name="projectId" label="For the project" options={projects} placeholder="None" />
        </Grid>
        <TextField name="interventionReference" label="Or for the maintenance visit" hint="The reference printed on the visit. Leave empty for a project." />
        <TextField name="note" label="Note" />
        <SubmitButton label="Take the stock out" />
      </VStack>
    </form>
  );
}

export function AdjustForm({ action, items, locations }: { action: FormAction } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="itemId" label="Item" options={items} required />
          <SelectField name="locationId" label="Place" options={locations} defaultValue={onlyPlace(locations)} required />
        </Grid>
        <TextField name="counted" label="Quantity counted" inputMode="decimal" hint="What is really there. The difference is saved, with your reason." required />
        <AreaField name="note" label="Reason" required />
        <SubmitButton label="Save the count" />
      </VStack>
    </form>
  );
}

export function TransferForm({ action, items, locations }: { action: FormAction } & StockOptions) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="itemId" label="Item" options={items} required />
        <Grid columns={TWO} gap={4}>
          <SelectField name="fromLocationId" label="From" options={locations} required />
          <SelectField name="toLocationId" label="To" options={locations} required />
        </Grid>
        <TextField name="quantity" label="Quantity" inputMode="decimal" required />
        <SubmitButton label="Move the stock" />
      </VStack>
    </form>
  );
}

const INVOICE_LINES = [0, 1, 2, 3, 4];

// A new invoice. The projects offered are those of the chosen customer.
export function InvoiceForm({ action, customers, projects }: { action: FormAction; customers: Option[]; projects: (Option & { customerId: string })[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const [customerId, setCustomerId] = useState("");
  const own = projects.filter((project) => project.customerId === customerId);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <SelectField name="customerId" label="Customer" options={customers} value={customerId} onChange={setCustomerId} required />
          {own.length > 0 ? <SelectField key={customerId} name="projectId" label="Project" options={own} placeholder="None" /> : null}
          <DateField name="issueDate" label="Invoice date" defaultValue={isoToday()} required />
          <DateField name="dueDate" label="Due on" />
        </Grid>
        {INVOICE_LINES.map((index) => (
          <Grid key={index} columns={{ minWidth: 130, max: 4, repeat: "fit" }} gap={3}>
            <TextField name={`line.${index}.description`} label={`Line ${index + 1}`} hint={index === 0 ? "What is invoiced." : undefined} required={index === 0} />
            <TextField name={`line.${index}.quantity`} label="Quantity" inputMode="decimal" defaultValue={index === 0 ? "1" : undefined} />
            <TextField name={`line.${index}.unitPrice`} label="Unit price" inputMode="decimal" />
            <TextField name={`line.${index}.taxRate`} label="Tax %" inputMode="decimal" hint={index === 0 ? "Leave empty for no tax." : undefined} />
          </Grid>
        ))}
        <Text type="supporting" color="secondary">
          Lines without a description are left out. The invoice is saved as a draft: you check the totals, then issue it.
        </Text>
        <AreaField name="notes" label="Notes on the invoice" />
        <SubmitButton label="Save as draft" />
      </VStack>
    </form>
  );
}

export function PaymentForm({ action, owed }: { action: FormAction; owed: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO} gap={4}>
          <TextField name="amount" label="Amount" inputMode="decimal" defaultValue={owed} required />
          <DateField name="paidOn" label="Paid on" defaultValue={isoToday()} required />
          <SelectField name="method" label="Paid by" options={options(PAYMENT_METHODS)} defaultValue="transfer" required />
          <TextField name="reference" label="Reference" hint="Cheque or transfer number." />
        </Grid>
        <TextField name="note" label="Note" />
        <SubmitButton label="Record the payment" />
      </VStack>
    </form>
  );
}

export function ExpenseForm({ action, suppliers, projects }: { action: FormAction; suppliers: Option[]; projects: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="description" label="What was paid for" required />
        <Grid columns={TWO} gap={4}>
          <TextField name="amount" label="Amount" inputMode="decimal" required />
          <SelectField name="category" label="Category" options={options(EXPENSE_CATEGORIES)} required />
          <DateField name="expenseDate" label="Date" defaultValue={isoToday()} required />
          <DateField name="dueDate" label="To pay by" />
          {suppliers.length > 0 ? <SelectField name="supplierId" label="Supplier" options={suppliers} placeholder="None" /> : null}
          <TextField name="documentNumber" label="Invoice number" hint="The number on the supplier's invoice." />
          {projects.length > 0 ? <SelectField name="projectId" label="Charged to the project" options={projects} placeholder="None: a running cost" /> : null}
        </Grid>
        <CheckField name="paid" label="Already paid" />
        <SubmitButton label="Record the expense" />
      </VStack>
    </form>
  );
}

export function RolePermissionsForm({ action, permissions, held }: { action: FormAction; permissions: { key: string; label: string }[]; held: string[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        {permissions.map((permission) => (
          <CheckField key={permission.key} name={`perm.${permission.key}`} label={permission.label} defaultChecked={held.includes(permission.key)} />
        ))}
        <SubmitButton label="Save permissions" />
      </VStack>
    </form>
  );
}
