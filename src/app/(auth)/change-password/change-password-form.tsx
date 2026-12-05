"use client";

import { useActionState } from "react";
import { FormError, SubmitButton } from "@/ui/form-bits";
import { NewPasswordFields } from "@/ui/new-password-fields";
import { changePasswordAction } from "../actions";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div>
        <label htmlFor="currentPassword" className="field-label">
          Current password
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          className="field-input"
          autoComplete="current-password"
          required
        />
      </div>
      <NewPasswordFields />
      <SubmitButton pendingLabel="Saving…">Save new password</SubmitButton>
    </form>
  );
}
