"use client";

import { useActionState } from "react";
import { VStack } from "./ds";
import { FormMessages, SubmitButton } from "./fields";
import type { FormAction } from "./form-state";
import { NewPasswordFields } from "./new-password-fields";

export function SetPasswordForm({ action, submitLabel }: { action: FormAction; submitLabel: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <NewPasswordFields />
        <SubmitButton label={submitLabel} wide />
      </VStack>
    </form>
  );
}
