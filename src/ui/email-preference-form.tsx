"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { Text, VStack } from "./ds";
import { CheckField, FormMessages, SubmitButton } from "./fields";
import type { FormAction } from "./form-state";

// The person's own choice: notifications by email as well, or in the application only.
export function EmailPreferenceForm({ action, on, address }: { action: FormAction; on: boolean; address: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <CheckField name="email" label={t("notif.byEmail")} hint={t("notif.sentTo", { address })} defaultChecked={on} />
        <SubmitButton label={t("common.save")} variant="secondary" />
      </VStack>
    </form>
  );
}

// The same choice for WhatsApp. Without a phone number on the person's
// profile there is nowhere to send, so the choice is explained, not offered.
export function WhatsappPreferenceForm({ action, on, phone }: { action: FormAction; on: boolean; phone: string | null }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  if (!phone) return <Text color="secondary">{t("notif.whatsappNoPhone")}</Text>;
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <CheckField name="whatsapp" label={t("notif.byWhatsapp")} hint={t("notif.sentTo", { address: phone })} defaultChecked={on} />
        <SubmitButton label={t("common.save")} variant="secondary" />
      </VStack>
    </form>
  );
}
