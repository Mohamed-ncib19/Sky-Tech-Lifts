"use client";

import { useActionState } from "react";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { Grid, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const PRIORITIES: Option[] = Object.entries(INTERVENTION_PRIORITIES).map(([value, label]) => ({ value, label }));

// Confirms the appointment of an approved request and, when a person is
// chosen, gives them the visit in the same step.
export function AppointmentForm({
  action,
  people,
  today,
  preferredDate,
  preferredTime,
}: {
  action: FormAction;
  people: Option[];
  today: string;
  // The client's wish, offered as the starting value when it has not passed.
  preferredDate: string;
  preferredTime: string | null;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField
            name="date"
            label="Appointment date"
            defaultValue={preferredDate >= today ? preferredDate : undefined}
            min={today}
            required
          />
          <TextField name="time" label="Appointment time" defaultValue={preferredTime} hint="Optional, for example 09:30." />
          {people.length > 0 ? (
            <SelectField name="assigneeId" label="Carried out by" options={people} placeholder="Decide later" hint="Optional. They are notified at once." />
          ) : null}
          <SelectField name="priority" label="Priority" options={PRIORITIES} defaultValue="normal" />
        </Grid>
        <AreaField name="instructions" label="Instructions for the visit" rows={2} />
        <AreaField name="internalNotes" label="Internal notes" rows={2} hint="For the person who carries out the visit. Never shown to the client." />
        <SubmitButton label="Confirm appointment" />
      </VStack>
    </form>
  );
}

// Gives the visit to a person, or to another person.
export function AssignVisitForm({ action, people, button }: { action: FormAction; people: Option[]; button: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="assigneeId" label="Carried out by" options={people} required />
        <AreaField name="internalNotes" label="Internal notes" rows={2} hint="For this person. Never shown to the client." />
        <SubmitButton label={button} />
      </VStack>
    </form>
  );
}

// Moves the appointment. The earlier date stays in the schedule history.
export function RescheduleForm({ action, today, date, time }: { action: FormAction; today: string; date: string; time: string | null }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="date" label="New date" defaultValue={date >= today ? date : undefined} min={today} required />
          <TextField name="time" label="New time" defaultValue={time} hint="Optional, for example 09:30." />
        </Grid>
        <AreaField name="reason" label="Reason, shown to the client" rows={2} />
        <SubmitButton label="Move appointment" />
      </VStack>
    </form>
  );
}
