"use client";

import { useActionState, useState } from "react";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Divider, Grid, Heading, Text, VStack } from "./ds";
import { AreaField, CheckField, DateField, FormMessages, SelectField, SubmitButton, TextField, useResetKey } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;
const THREE_COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;

export const CUSTOMER_TYPES: Record<string, string> = {
  hotel: "Hotel or resort",
  residential: "Residential building",
  commercial: "Commercial building",
  office: "Office building",
  other: "Other",
};
const CUSTOMER_TYPE_OPTIONS = Object.entries(CUSTOMER_TYPES).map(([value, label]) => ({ value, label }));

export type CustomerValues = {
  name: string;
  customerType: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  notes: string | null;
};

// A new customer, or the details of an existing one (pass `customer`).
export function CustomerForm({ action, customer }: { action: FormAction; customer?: CustomerValues }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="name" label="Customer name" defaultValue={customer?.name} required />
          <SelectField
            name="customerType"
            label="Type"
            options={CUSTOMER_TYPE_OPTIONS}
            defaultValue={customer?.customerType ?? undefined}
            placeholder="Not specified"
          />
          <TextField name="phone" label="Phone" type="tel" defaultValue={customer?.phone} />
          <TextField name="email" label="Email" type="email" defaultValue={customer?.email} />
          <TextField name="address" label="Address" defaultValue={customer?.address} />
          <TextField name="city" label="City" defaultValue={customer?.city} />
        </Grid>
        <AreaField name="notes" label="Notes" defaultValue={customer?.notes} />
        <SubmitButton label={customer ? "Save changes" : "Create customer"} />
      </VStack>
    </form>
  );
}

export type ContactValues = { fullName: string; position: string | null; phone: string | null; email: string | null; isPrimary: boolean };

// A person to call or write to at the customer. Not a portal account.
export function ContactForm({ action, contact }: { action: FormAction; contact?: ContactValues }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label="Full name" defaultValue={contact?.fullName} required />
          <TextField name="position" label="Role" defaultValue={contact?.position} hint="For example: general manager, accounting." />
          <TextField name="phone" label="Phone" type="tel" defaultValue={contact?.phone} />
          <TextField name="email" label="Email" type="email" defaultValue={contact?.email} />
        </Grid>
        <CheckField name="isPrimary" label="Main contact" defaultChecked={contact?.isPrimary} hint="The first person to call. One per customer." />
        <SubmitButton label={contact ? "Save changes" : "Add contact"} />
      </VStack>
    </form>
  );
}

export function BuildingForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <TextField name="name" label="Building name" required />
          <TextField name="city" label="Building city" />
          <TextField name="address" label="Building address" />
          <TextField name="contactName" label="On-site contact" />
          <TextField name="contactPhone" label="Contact phone" type="tel" />
        </Grid>
        <SubmitButton label="Add building" variant="secondary" />
      </VStack>
    </form>
  );
}

export type CustomerOption = { id: string; name: string; buildings: { id: string; name: string }[] };

// One form for the whole setup: the project, its customer and building (picked
// or created on the spot), and how many elevators it installs.
export function ProjectForm({
  action,
  customers,
  currency,
  initialCustomerId,
  canAddCustomer,
}: {
  action: FormAction;
  customers: CustomerOption[];
  currency: string;
  initialCustomerId?: string;
  canAddCustomer: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const hasCustomers = customers.length > 0;
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(hasCustomers ? "existing" : "new");
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const buildings = customers.find((c) => c.id === customerId)?.buildings ?? [];
  const [buildingChoice, setBuildingChoice] = useState<"existing" | "new">("existing");
  // A new customer has no building yet, and neither has a customer without one.
  const buildingMode = customerMode === "new" || (customerId !== "" && buildings.length === 0) ? "new" : buildingChoice;

  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />

        <VStack gap={4}>
          <Heading level={3} accessibilityLevel={2}>
            Customer and site
          </Heading>
          {hasCustomers && canAddCustomer ? (
            <RadioList
              label="Customer"
              isLabelHidden
              orientation="horizontal"
              value={customerMode}
              onChange={(value) => setCustomerMode(value === "new" ? "new" : "existing")}>
              <RadioListItem value="existing" label="Existing customer" />
              <RadioListItem value="new" label="New customer" />
            </RadioList>
          ) : null}
          <input type="hidden" name="customerMode" value={customerMode} />
          <input type="hidden" name="buildingMode" value={buildingMode} />

          {customerMode === "existing" ? (
            <Grid columns={TWO_COLUMNS} gap={4}>
              <SelectField
                name="customerId"
                label="Customer"
                options={customers.map((c) => ({ value: c.id, label: c.name }))}
                value={customerId}
                onChange={setCustomerId}
                placeholder="Choose a customer"
                required
              />
              {buildingMode === "existing" ? (
                <SelectField
                  key={customerId}
                  name="buildingId"
                  label="Building"
                  options={buildings.map((b) => ({ value: b.id, label: b.name }))}
                  placeholder={customerId ? "Choose a building" : "Choose a customer first"}
                  disabled={!customerId}
                  hint="The site where the elevators are installed."
                  required
                />
              ) : (
                <TextField name="newBuildingName" label="New building name" required hint="The site where the elevators are installed." />
              )}
            </Grid>
          ) : (
            <Grid columns={TWO_COLUMNS} gap={4}>
              <TextField name="newCustomerName" label="Customer name" required />
              <SelectField name="newCustomerType" label="Customer type" options={CUSTOMER_TYPE_OPTIONS} placeholder="Not specified" />
              <TextField name="newCustomerCity" label="City" />
              <TextField name="newBuildingName" label="Building name" required hint="The site where the elevators are installed." />
            </Grid>
          )}

          {customerMode === "existing" && customerId && buildings.length > 0 && canAddCustomer ? (
            <RadioList
              label="Building"
              isLabelHidden
              orientation="horizontal"
              value={buildingChoice}
              onChange={(value) => setBuildingChoice(value === "new" ? "new" : "existing")}>
              <RadioListItem value="existing" label="Existing building" />
              <RadioListItem value="new" label="New building" />
            </RadioList>
          ) : null}
        </VStack>

        <Divider />

        <VStack gap={4}>
          <Heading level={3} accessibilityLevel={2}>
            Project
          </Heading>
          <TextField name="name" label="Project name" required />
          <Grid columns={TWO_COLUMNS} gap={4}>
            <DateField name="startDate" label="Start date" />
            <DateField name="expectedEndDate" label="Expected completion" />
            <TextField
              name="contractValue"
              label={`Contract value (${currency})`}
              inputMode="decimal"
              hint="Optional. Up to 3 decimals, for example 485000.500."
            />
            <TextField
              name="elevatorCount"
              label="Elevators to install"
              inputMode="numeric"
              hint="Optional. Creates that many planned elevators; details can follow."
            />
          </Grid>
          <AreaField name="description" label="Description" />
        </VStack>

        <VStack gap={2}>
          <SubmitButton label="Create project" />
          <Text type="supporting" color="secondary">
            Everything on this page is saved together.
          </Text>
        </VStack>
      </VStack>
    </form>
  );
}

export function ElevatorForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={THREE_COLUMNS} gap={4}>
          <TextField name="elevatorType" label="Type" hint="For example passenger, service, freight." />
          <TextField name="manufacturer" label="Manufacturer" />
          <TextField name="model" label="Model" />
          <TextField name="serialNumber" label="Serial number" />
          <TextField name="capacityKg" label="Capacity (kg)" inputMode="numeric" />
          <TextField name="floorsServed" label="Floors served" inputMode="numeric" />
        </Grid>
        <SubmitButton label="Add elevator" />
      </VStack>
    </form>
  );
}
