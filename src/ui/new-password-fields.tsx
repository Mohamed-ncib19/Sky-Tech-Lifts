"use client";

import { usePreferences } from "@/i18n/client";
import { TextField } from "./fields";

export function NewPasswordFields() {
  const { t } = usePreferences();
  return (
    <>
      <TextField
        name="newPassword"
        label={t("auth.changePassword.new")}
        type="password"
        autoComplete="new-password"
        hint={t("acct.passwordHint")}
      />
      <TextField name="confirmPassword" label={t("auth.changePassword.confirm")} type="password" autoComplete="new-password" />
    </>
  );
}
