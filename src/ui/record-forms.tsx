"use client";

import { useActionState, useState } from "react";
import { FormError, SubmitButton } from "./form-bits";
import type { FormAction, FormState } from "./form-state";

function Field(props: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  hint?: string;
  inputMode?: "numeric" | "decimal";
}) {
  return (
    <div>
      <label htmlFor={props.name} className="field-label">
        {props.label}
      </label>
      <input
        id={props.name}
        name={props.name}
        type={props.type ?? "text"}
        required={props.required}
        inputMode={props.inputMode}
        className="field-input"
        aria-describedby={props.hint ? `${props.name}-hint` : undefined}
      />
      {props.hint ? (
        <p id={`${props.name}-hint`} className="mt-1 text-sm text-steel-600">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}

function Saved({ state }: { state: FormState }) {
  return (
    <p role="status" aria-live="polite" className={state?.ok ? "notice-ok" : "sr-only"}>
      {state?.ok}
    </p>
  );
}

export const CUSTOMER_TYPES: Record<string, string> = {
  hotel: "Hotel or resort",
  residential: "Residential building",
  commercial: "Commercial building",
  office: "Office building",
  other: "Other",
};

export function CustomerForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state?.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Customer name" required />
        <div>
          <label htmlFor="customerType" className="field-label">
            Type
          </label>
          <select id="customerType" name="customerType" className="field-input" defaultValue="">
            <option value="">Not specified</option>
            {Object.entries(CUSTOMER_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Field name="phone" label="Phone" type="tel" />
        <Field name="email" label="Email" type="email" />
        <Field name="address" label="Address" />
        <Field name="city" label="City" />
      </div>
      <div>
        <label htmlFor="notes" className="field-label">
          Notes
        </label>
        <textarea id="notes" name="notes" rows={3} className="field-input" />
      </div>
      <SubmitButton pendingLabel="Creating…" className="btn-primary">
        Create customer
      </SubmitButton>
    </form>
  );
}

export function BuildingForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state?.error} />
      <Saved state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Building name" required />
        <Field name="city" label="Building city" />
        <Field name="address" label="Building address" />
        <Field name="contactName" label="On-site contact" />
        <Field name="contactPhone" label="Contact phone" type="tel" />
      </div>
      <SubmitButton pendingLabel="Adding…" className="btn-primary">
        Add building
      </SubmitButton>
    </form>
  );
}

export type CustomerOption = { id: string; name: string; buildings: { id: string; name: string }[] };

export function ProjectForm({
  action,
  customers,
  currency,
  initialCustomerId,
}: {
  action: FormAction;
  customers: CustomerOption[];
  currency: string;
  initialCustomerId?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const buildings = customers.find((c) => c.id === customerId)?.buildings ?? [];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state?.error} />
      <Field name="name" label="Project name" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="customerId" className="field-label">
            Customer
          </label>
          <select
            id="customerId"
            name="customerId"
            className="field-input"
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
          >
            <option value="">Choose a customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="buildingId" className="field-label">
            Building
          </label>
          <select
            id="buildingId"
            name="buildingId"
            className="field-input"
            key={customerId}
            defaultValue=""
            aria-describedby="buildingId-hint"
          >
            <option value="">{customerId ? "Choose a building" : "Choose a customer first"}</option>
            {buildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
          <p id="buildingId-hint" className="mt-1 text-sm text-steel-600">
            {customerId && buildings.length === 0
              ? "This customer has no building yet. Add one on the customer's page."
              : "The site where the elevators are installed."}
          </p>
        </div>
        <Field name="startDate" label="Start date" type="date" />
        <Field name="expectedEndDate" label="Expected completion" type="date" />
        <Field
          name="contractValue"
          label={`Contract value (${currency})`}
          inputMode="decimal"
          hint="Optional. Up to 3 decimals, for example 485000.500."
        />
      </div>
      <div>
        <label htmlFor="description" className="field-label">
          Description
        </label>
        <textarea id="description" name="description" rows={3} className="field-input" />
      </div>
      <SubmitButton pendingLabel="Creating…" className="btn-primary">
        Create project
      </SubmitButton>
    </form>
  );
}

export function ElevatorForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state?.error} />
      <Saved state={state} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field name="elevatorType" label="Type" hint="For example passenger, service, freight." />
        <Field name="manufacturer" label="Manufacturer" />
        <Field name="model" label="Model" />
        <Field name="serialNumber" label="Serial number" />
        <Field name="capacityKg" label="Capacity (kg)" inputMode="numeric" />
        <Field name="floorsServed" label="Floors served" inputMode="numeric" />
      </div>
      <SubmitButton pendingLabel="Adding…" className="btn-primary">
        Add elevator
      </SubmitButton>
    </form>
  );
}
