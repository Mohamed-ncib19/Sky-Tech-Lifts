"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormError, SubmitButton } from "./form-bits";
import { NewPasswordFields } from "./new-password-fields";

export function SetPasswordForm({
  action,
  submitLabel,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <FormError message={state?.error} />
      <NewPasswordFields />
      <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
    </form>
  );
}
