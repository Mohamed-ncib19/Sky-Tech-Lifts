"use client";

import { useActionState } from "react";
import { Button, VStack } from "@/ui/ds";
import { FormMessages, SubmitButton, TextField } from "@/ui/fields";
import { NewPasswordFields } from "@/ui/new-password-fields";
import { changePasswordAction, logoutAction } from "../actions";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <VStack gap={3}>
      <form action={action}>
        <VStack gap={4}>
          <FormMessages state={state} />
          <TextField name="currentPassword" label="Current password" type="password" autoComplete="current-password" />
          <NewPasswordFields />
          <SubmitButton label="Save new password" wide />
        </VStack>
      </form>
      <form action={logoutAction}>
        <Button type="submit" variant="ghost" label="Sign out instead" />
      </form>
    </VStack>
  );
}
