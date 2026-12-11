"use client";

import { useActionState } from "react";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { priorityLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Grid, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const PRIORITIES = Object.keys(INTERVENTION_PRIORITIES);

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
  const { locale, t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField
            name="date"
            label={t("vf.date")}
            defaultValue={preferredDate >= today ? preferredDate : undefined}
            min={today}
            required
          />
          <TextField name="time" label={t("vf.time")} defaultValue={preferredTime} hint={t("rf.timeHint")} />
          {people.length > 0 ? (
            <SelectField name="assigneeId" label={t("maint.filter.person")} options={people} placeholder={t("vf.decideLater")} hint={t("vf.assigneeHint")} />
          ) : null}
          <SelectField name="priority" label={t("maint.priority")} options={PRIORITIES.map((value) => ({ value, label: priorityLabel(value, locale) }))} defaultValue="normal" />
        </Grid>
        <AreaField name="instructions" label={t("vf.instructions")} rows={2} />
        <AreaField name="internalNotes" label={t("maint.notes")} rows={2} hint={t("vf.notesHint")} />
        <SubmitButton label={t("vf.confirm")} />
      </VStack>
    </form>
  );
}

// Gives the visit to a person, or to another person.
export function AssignVisitForm({ action, people, button }: { action: FormAction; people: Option[]; button: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="assigneeId" label={t("maint.filter.person")} options={people} required />
        <AreaField name="internalNotes" label={t("maint.notes")} rows={2} hint={t("vf.notesHintAssign")} />
        <SubmitButton label={button} />
      </VStack>
    </form>
  );
}

// Chooses the chief who leads the work: to approve a request and give it in
// one step, or to give it to another chief. "none": the administration
// plans it itself.
export function ChiefForm({
  action,
  chiefs,
  defaultValue,
  button,
  hint,
}: {
  action: FormAction;
  chiefs: Option[];
  defaultValue: string | null;
  button: string;
  hint: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField
          name="leadId"
          label={t("chief.field")}
          options={[...chiefs, { value: "none", label: t("chief.none") }]}
          defaultValue={defaultValue ?? "none"}
          hint={hint}
          required
        />
        <SubmitButton label={button} />
      </VStack>
    </form>
  );
}

// Moves the appointment. The earlier date stays in the schedule history.
export function RescheduleForm({ action, today, date, time }: { action: FormAction; today: string; date: string; time: string | null }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="date" label={t("vf.newDate")} defaultValue={date >= today ? date : undefined} min={today} required />
          <TextField name="time" label={t("vf.newTime")} defaultValue={time} hint={t("rf.timeHint")} />
        </Grid>
        <AreaField name="reason" label={t("maint.rejectReason")} rows={2} />
        <SubmitButton label={t("vf.move")} />
      </VStack>
    </form>
  );
}
