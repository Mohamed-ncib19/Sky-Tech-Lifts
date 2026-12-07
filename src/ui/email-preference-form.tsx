"use client";

import { useActionState } from "react";
import { VStack } from "./ds";
import { CheckField, FormMessages, SubmitButton } from "./fields";
import type { FormAction } from "./form-state";

// The person's own choice: notifications by email as well, or in the application only.
export function EmailPreferenceForm({ action, on, address }: { action: FormAction; on: boolean; address: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <CheckField name="email" label="Also send me these by email" hint={`Sent to ${address}.`} defaultChecked={on} />
        <SubmitButton label="Save" variant="secondary" />
      </VStack>
    </form>
  );
}
