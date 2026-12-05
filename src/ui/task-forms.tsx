"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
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

const PRIORITIES: Option[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

// The short form on a project page: a title is enough, the rest can follow.
export function NewTaskForm({ action, people }: { action: FormAction; people: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <VStack key={resetKey} gap={4}>
          <TextField name="title" label="Task title" required />
          <Grid columns={TWO_COLUMNS} gap={4}>
            <SelectField name="assigneeId" label="Assigned to" options={people} placeholder="Nobody yet" />
            <DateField name="dueDate" label="Due date" />
            <SelectField name="priority" label="Priority" options={PRIORITIES} defaultValue="normal" />
          </Grid>
          <CheckField
            name="requiresApproval"
            label="Needs approval when done"
            hint="The finished task waits for a manager's approval before it counts as completed."
            defaultChecked
          />
          <CheckField
            name="requiredForCompletion"
            label="Must be done before the project is finished"
            hint="The chief cannot submit the final completion while this task is open."
          />
        </VStack>
        <SubmitButton label="Create task" variant="secondary" />
      </VStack>
    </form>
  );
}

export function AssignTaskForm({ action, people, reassign }: { action: FormAction; people: Option[]; reassign: boolean }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <SelectField key={resetKey} name="assigneeId" label="Assign to" options={people} placeholder="Choose a person" />
        <SubmitButton label={reassign ? "Reassign" : "Assign"} variant={reassign ? "secondary" : "primary"} />
      </VStack>
    </form>
  );
}

// Percentage, note and photos: any of the three is enough.
export function ProgressForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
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
          <TextField name="percentage" label="Progress (%)" inputMode="numeric" hint="From 0 to 99. The task reaches 100 when it is done." />
          <AreaField name="note" label="Note" rows={2} />
        </VStack>
        <FileInput
          label="Photos"
          description="Optional. Up to 5 photos, JPEG, PNG or WebP."
          value={photos}
          onChange={(files) => setPhotos(Array.isArray(files) ? files : files ? [files] : [])}
          accept="image/jpeg,image/png,image/webp"
          isMultiple
          maxFiles={5}
          maxSize={MAX_PHOTO_BYTES}
          width="100%"
        />
        <SubmitButton label="Save progress" variant="secondary" />
      </VStack>
    </form>
  );
}

// An action that must say why (a blocker, a correction).
export function ReasonForm({
  action,
  label,
  button,
  variant = "secondary",
}: {
  action: FormAction;
  label: string;
  button: string;
  variant?: "secondary" | "destructive";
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

const ROLES: Option[] = [
  { value: "chief", label: "Chief" },
  { value: "manager", label: "Manager" },
  { value: "technician", label: "Technician" },
];

export function TeamForm({ action, people }: { action: FormAction; people: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <SelectField name="userId" label="Person" options={people} placeholder="Choose a person" />
          <SelectField name="role" label="Role on the project" options={ROLES} placeholder="Choose a role" />
        </Grid>
        <SubmitButton label="Add to team" variant="secondary" />
      </VStack>
    </form>
  );
}
