import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireSession } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const [session, { t }] = await Promise.all([requireSession({ allowPendingPasswordChange: true }), getTranslator()]);
  return (
    <AuthFrame
      title={t("auth.changePassword.title")}
      intro={session.user.mustChangePassword ? t("auth.changePassword.intro") : undefined}>
      <ChangePasswordForm />
    </AuthFrame>
  );
}
