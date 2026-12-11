"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { labelFor, priorityLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Grid, VStack } from "./ds";
import {
  AreaField,
  CheckField,
  DateField,
  FormMessages,
  SelectField,
  SubmitButton,
  TextField,
  useResetKey,
  type Option,
} from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const PRIORITIES = ["low", "normal", "high", "urgent"];

// The short form on a project page: a title is enough, the rest can follow.
export function NewTaskForm({ action, people }: { action: FormAction; people: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <VStack key={resetKey} gap={4}>
          <TextField name="title" label={t("tf.title")} required />
          <Grid columns={TWO_COLUMNS} gap={4}>
            <SelectField name="assigneeId" label={t("task.filter.assignedTo")} options={people} placeholder={t("ui.nobodyYet")} />
            <DateField name="dueDate" label={t("tf.dueDate")} />
            <SelectField name="priority" label={t("maint.priority")} options={PRIORITIES.map((value) => ({ value, label: priorityLabel(value, locale) }))} defaultValue="normal" />
          </Grid>
          <CheckField
            name="requiresApproval"
            label={t("tf.needsApproval")}
            hint={t("tf.needsApprovalHint")}
            defaultChecked
          />
          <CheckField
            name="requiredForCompletion"
            label={t("tf.required")}
            hint={t("tf.requiredHint")}
          />
        </VStack>
        <SubmitButton label={t("tf.create")} />
      </VStack>
    </form>
  );
}

export function AssignTaskForm({ action, people, reassign }: { action: FormAction; people: Option[]; reassign: boolean }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <SelectField key={resetKey} name="assigneeId" label={t("tf.assignTo")} options={people} placeholder={t("tf.choosePerson")} />
        <SubmitButton label={reassign ? t("maint.reassignButton") : t("maint.assignButton")} />
      </VStack>
    </form>
  );
}

// Percentage, note and photos: any of the three is enough.
export function ProgressForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  const [photos, setPhotos] = useState<File[]>([]);
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setPhotos([]);
  }
  return (
    <form
      action={(formData) => {
        for (const photo of photos) formData.append("photos", photo);
        formAction(formData);
      }}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <VStack key={resetKey} gap={4}>
          <TextField name="percentage" label={t("tf.progress")} inputMode="numeric" hint={t("tf.progressHint")} />
          <AreaField name="note" label={t("form.note")} rows={2} />
        </VStack>
        <FileInput
          label={t("cmp.photos")}
          description={t("tf.photosHint")}
          value={photos}
          onChange={(files) => setPhotos(Array.isArray(files) ? files : files ? [files] : [])}
          accept="image/jpeg,image/png,image/webp"
          isMultiple
          maxFiles={5}
          maxSize={MAX_PHOTO_BYTES}
          width="100%"
        />
        <SubmitButton label={t("tf.saveProgress")} />
      </VStack>
    </form>
  );
}

// An action that must say why (a blocker, a correction).
export function ReasonForm({
  action,
  label,
  button,
  variant = "primary",
}: {
  action: FormAction;
  label: string;
  button: string;
  variant?: "primary" | "secondary" | "destructive";
}) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <AreaField key={resetKey} name="reason" label={label} rows={2} />
        <SubmitButton label={button} variant={variant} />
      </VStack>
    </form>
  );
}

const TEAM_ROLES = ["chief", "manager", "technician"];

export function TeamForm({ action, people }: { action: FormAction; people: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <SelectField name="userId" label={t("tf.person")} options={people} placeholder={t("tf.choosePerson")} />
          <SelectField name="role" label={t("tf.projectRole")} options={TEAM_ROLES.map((value) => ({ value, label: labelFor("teamRole", value, locale) }))} placeholder={t("tf.chooseRole")} />
        </Grid>
        <SubmitButton label={t("tf.addToTeam")} />
      </VStack>
    </form>
  );
}
