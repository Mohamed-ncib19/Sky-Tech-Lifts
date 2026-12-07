"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { VStack } from "@/ui/ds";
import { FormMessages, SubmitButton, TextField } from "@/ui/fields";
import { loginAction } from "../actions";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  const { t } = usePreferences();
  return (
    <form action={action}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="identifier" label={t("auth.identifier")} autoComplete="username" autoFocus />
        <TextField name="password" label={t("auth.password")} type="password" autoComplete="current-password" />
        <SubmitButton label={t("auth.signIn")} wide />
      </VStack>
    </form>
  );
}
