"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { Button, VStack } from "@/ui/ds";
import { FormMessages, SubmitButton, TextField } from "@/ui/fields";
import { NewPasswordFields } from "@/ui/new-password-fields";
import { changePasswordAction, logoutAction } from "../actions";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);
  const { t } = usePreferences();
  return (
    <VStack gap={3}>
      <form action={action}>
        <VStack gap={4}>
          <FormMessages state={state} />
          <TextField name="currentPassword" label={t("auth.changePassword.current")} type="password" autoComplete="current-password" />
          <NewPasswordFields />
          <SubmitButton label={t("auth.changePassword.save")} wide />
        </VStack>
      </form>
      <form action={logoutAction}>
        <Button type="submit" variant="ghost" label={t("topbar.signOut")} />
      </form>
    </VStack>
  );
}
