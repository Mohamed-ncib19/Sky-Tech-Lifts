"use client";

import { useActionState } from "react";
import { VStack } from "./ds";
import { AreaField, CheckField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

// Moves a project to another stage of its lifecycle. The note says why.
export function MoveStageForm({ action, stages }: { action: FormAction; stages: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="stageId" label="New stage" options={stages} required />
        <AreaField name="note" label="Note" rows={2} hint="Optional. Kept in the stage history." />
        <SubmitButton label="Move the project" />
      </VStack>
    </form>
  );
}

// A stage of the lifecycle: its name and, for an existing one, whether it is in use.
export function StageForm({ action, stage }: { action: FormAction; stage?: { label: string; isActive: boolean } }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="label" label="Stage name" defaultValue={stage?.label} required />
        {stage ? (
          <CheckField
            name="isActive"
            label="In use"
            defaultChecked={stage.isActive}
            hint="A stage that is not in use is no longer offered. Projects that passed through it keep it in their history."
          />
        ) : null}
        <SubmitButton label={stage ? "Save changes" : "Add stage"} />
      </VStack>
    </form>
  );
}
