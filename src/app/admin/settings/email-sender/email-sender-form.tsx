"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { VStack } from "@/ui/ds";
import { FieldGrid, FormActions, FormMessages, FormSection, FormSections, SubmitButton, TextField } from "@/ui/fields";
import type { FormAction } from "@/ui/form-state";

type Values = { smtpHost: string; smtpPort: number; smtpUser: string | null; mailFrom: string; hasPassword: boolean } | null;

// The stored mail server settings. The password is never sent to the browser:
// the field is empty, and leaving it empty keeps the stored one.
export function EmailSenderForm({ action, config }: { action: FormAction; config: Values }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("fs.server")} description={t("fs.server.desc")}>
            <FieldGrid>
              <TextField name="smtpHost" label={t("mail.host")} defaultValue={config?.smtpHost} hint={t("mail.hostHint")} required />
              <TextField name="smtpPort" label={t("mail.port")} inputMode="numeric" defaultValue={String(config?.smtpPort ?? 587)} required />
              <TextField name="smtpUser" label={t("mail.user")} defaultValue={config?.smtpUser} autoComplete="off" />
              <TextField
                name="smtpPass"
                label={t("mail.password")}
                type="password"
                autoComplete="new-password"
                hint={config?.hasPassword ? t("mail.passwordKept") : t("mail.passwordHint")}
              />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("fs.sender")} description={t("fs.sender.desc")}>
            <TextField name="mailFrom" label={t("mail.from")} type="email" defaultValue={config?.mailFrom} hint={t("mail.fromHint")} required />
          </FormSection>
        </FormSections>
        <FormActions>
          <SubmitButton label={t("mail.save")} />
        </FormActions>
      </VStack>
    </form>
  );
}
