"use client";

import { usePreferences } from "@/i18n/client";
import { TextField } from "./fields";

export function NewPasswordFields() {
  const { locale, t } = usePreferences();
  return (
    <>
      <TextField
        name="newPassword"
        label={t("auth.changePassword.new")}
        type="password"
        autoComplete="new-password"
        hint={locale === "fr" ? "Au moins 10 caractères." : "At least 10 characters."}
      />
      <TextField name="confirmPassword" label={t("auth.changePassword.confirm")} type="password" autoComplete="new-password" />
    </>
  );
}
