"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { VStack } from "./ds";
import { AreaField, CheckField, FormMessages, SelectField, SubmitButton, TextField, type Option } from "./fields";
import type { FormAction } from "./form-state";

// Moves a project to another stage of its lifecycle. The note says why.
export function MoveStageForm({ action, stages }: { action: FormAction; stages: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="stageId" label={t("sf.newStage")} options={stages} required />
        <AreaField name="note" label={t("form.note")} rows={2} hint={t("sf.noteHint")} />
        <SubmitButton label={t("sf.move")} />
      </VStack>
    </form>
  );
}

// A stage of the lifecycle: its name and, for an existing one, whether it is in use.
export function StageForm({ action, stage }: { action: FormAction; stage?: { label: string; isActive: boolean } }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="label" label={t("sf.name")} defaultValue={stage?.label} required />
        {stage ? (
          <CheckField
            name="isActive"
            label={t("cmp.inUse")}
            defaultChecked={stage.isActive}
            hint={t("sf.inUseHint")}
          />
        ) : null}
        <SubmitButton label={stage ? t("rec.saveChanges") : t("sf.add")} />
      </VStack>
    </form>
  );
}
