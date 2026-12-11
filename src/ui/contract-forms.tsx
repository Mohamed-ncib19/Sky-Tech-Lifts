"use client";

import Form from "next/form";
import { useActionState } from "react";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { INSPECTION_CATEGORIES } from "@/domain/maintenance-contract";
import { categoryLabel, priorityLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Button, Card, Grid, HStack, VStack } from "./ds";
import { AreaField, CheckField, DateField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const PRIORITIES = Object.keys(INTERVENTION_PRIORITIES);

// First step of a new contract: whose it is. The choice goes in the address,
// and the page then offers that customer's elevators.
export function ContractCustomerPicker({ customers, customerId }: { customers: Option[]; customerId?: string }) {
  const { t } = usePreferences();
  return (
    <Form action="/admin/contracts/new" aria-label={t("ctr.customerOf")}>
      <VStack gap={3}>
        <SelectField name="customer" label={t("col.customer")} options={customers} defaultValue={customerId} required />
        <HStack>
          <Button type="submit" label={customerId ? t("ctr.changeCustomer") : t("ctr.continue")} variant={customerId ? "secondary" : "primary"} />
        </HStack>
      </VStack>
    </Form>
  );
}

// The contract itself: which elevators, from when to when, and its terms.
// Each elevator is a tick box named "elevator.<id>".
export function ContractForm({ action, elevators, today, cancelHref }: { action: FormAction; elevators: Option[]; today: string; cancelHref?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("ctr.elevatorsCovered")} description={t("fs.elevators.desc")}>
            <Card variant="muted" padding={4}>
              <Grid columns={{ minWidth: 220, max: 2, repeat: "fit" }} gap={3} role="group" aria-label={t("ctr.elevatorsCovered")}>
                {elevators.map((elevator) => (
                  <CheckField key={elevator.value} name={`elevator.${elevator.value}`} label={elevator.label} defaultChecked={elevators.length === 1} />
                ))}
              </Grid>
            </Card>
          </FormSection>
          <FormSection title={t("fs.period")} description={t("fs.period.desc")}>
            <FieldGrid>
              <DateField name="startDate" label={t("ctr.firstDay")} defaultValue={today} required />
              <DateField name="endDate" label={t("ctr.lastDay")} hint={t("ctr.lastDayHint")} />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("ctr.terms")} description={t("fs.terms.desc")}>
            <AreaField name="terms" label={t("ctr.terms")} rows={4} hint={t("ctr.termsHint")} />
          </FormSection>
        </FormSections>
        <FormActions cancelHref={cancelHref}>
          <SubmitButton label={t("ctr.create")} />
        </FormActions>
      </VStack>
    </form>
  );
}

// Ends a contract before its last day. It stays on record with the reason.
export function EndContractForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name="reason" label={t("form.reason")} rows={2} />
        <SubmitButton label={t("ctr.end")} variant="destructive" />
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
  const { locale, t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <SelectField name="elevatorId" label={t("col.elevator")} options={elevators} defaultValue={elevators.length === 1 ? elevators[0].value : undefined} required />
          <SelectField name="category" label={t("maint.whatPlanned")} options={INSPECTION_CATEGORIES.map((value) => ({ value, label: categoryLabel(value, locale) }))} defaultValue="inspection" required />
          <DateField name="date" label={t("col.date")} min={today} hint={lastDay ? t("ctr.runsUntil", { date: lastDay }) : undefined} required />
          <TextField name="time" label={t("ctr.time")} hint={t("rf.timeHint")} />
          {people.length > 0 ? (
            <SelectField name="assigneeId" label={t("maint.filter.person")} options={people} placeholder={t("vf.decideLater")} hint={t("vf.assigneeHint")} />
          ) : null}
          <SelectField name="priority" label={t("maint.priority")} options={PRIORITIES.map((value) => ({ value, label: priorityLabel(value, locale) }))} defaultValue="normal" />
        </Grid>
        <AreaField name="instructions" label={t("vf.instructions")} rows={2} hint={t("ctr.instructionsHint")} />
        <SubmitButton label={t("ctr.planVisit")} />
      </VStack>
    </form>
  );
}
