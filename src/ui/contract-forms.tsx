"use client";

import Form from "next/form";
import { useActionState } from "react";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { INSPECTION_CATEGORIES } from "@/domain/maintenance-contract";
import { Button, Grid, HStack, Text, VStack } from "./ds";
import { AreaField, CheckField, DateField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const PRIORITIES: Option[] = Object.entries(INTERVENTION_PRIORITIES).map(([value, label]) => ({ value, label }));
const WHAT: Option[] = INSPECTION_CATEGORIES.map((value) => ({ value, label: REQUEST_CATEGORIES[value] }));

// First step of a new contract: whose it is. The choice goes in the address,
// and the page then offers that customer's elevators.
export function ContractCustomerPicker({ customers, customerId }: { customers: Option[]; customerId?: string }) {
  return (
    <Form action="/admin/contracts/new" aria-label="Customer of the contract">
      <VStack gap={3}>
        <SelectField name="customer" label="Customer" options={customers} defaultValue={customerId} required />
        <HStack>
          <Button type="submit" label={customerId ? "Change customer" : "Continue"} variant={customerId ? "secondary" : "primary"} />
        </HStack>
      </VStack>
    </Form>
  );
}

// The contract itself: which elevators, from when to when, and its terms.
// Each elevator is a tick box named "elevator.<id>".
export function ContractForm({ action, elevators, today }: { action: FormAction; elevators: Option[]; today: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <VStack gap={2} role="group" aria-label="Elevators covered">
          <Text weight="semibold">Elevators covered</Text>
          {elevators.map((elevator) => (
            <CheckField key={elevator.value} name={`elevator.${elevator.value}`} label={elevator.label} defaultChecked={elevators.length === 1} />
          ))}
        </VStack>
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="startDate" label="First day" defaultValue={today} required />
          <DateField name="endDate" label="Last day" hint="Leave empty when the contract has no end." />
        </Grid>
        <AreaField name="terms" label="Terms" rows={4} hint="What the contract covers, in your own words. Optional." />
        <SubmitButton label="Create contract" />
      </VStack>
    </form>
  );
}

// Ends a contract before its last day. It stays on record with the reason.
export function EndContractForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name="reason" label="Reason" rows={2} />
        <SubmitButton label="End contract" variant="destructive" />
      </VStack>
    </form>
  );
}

// Plans a visit the company decides itself, under the contract. The customer's
// portal users are told the date.
export function InspectionForm({
  action,
  elevators,
  people,
  today,
  lastDay,
}: {
  action: FormAction;
  elevators: Option[];
  people: Option[];
  today: string;
  lastDay?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <SelectField name="elevatorId" label="Elevator" options={elevators} defaultValue={elevators.length === 1 ? elevators[0].value : undefined} required />
          <SelectField name="category" label="What is planned" options={WHAT} defaultValue="inspection" required />
          <DateField name="date" label="Date" min={today} hint={lastDay ? `The contract runs until ${lastDay}.` : undefined} required />
          <TextField name="time" label="Time" hint="Optional, for example 09:30." />
          {people.length > 0 ? (
            <SelectField name="assigneeId" label="Carried out by" options={people} placeholder="Decide later" hint="Optional. They are notified at once." />
          ) : null}
          <SelectField name="priority" label="Priority" options={PRIORITIES} defaultValue="normal" />
        </Grid>
        <AreaField name="instructions" label="Instructions for the visit" rows={2} hint="Optional. The client reads this as the description of the visit." />
        <SubmitButton label="Plan the visit" />
      </VStack>
    </form>
  );
}
