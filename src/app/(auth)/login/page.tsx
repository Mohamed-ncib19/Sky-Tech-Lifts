import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslator } from "@/i18n/server";
import { getSession, homePath } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { Banner, Text } from "@/ui/ds";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await getSession();
  if (session) redirect(session.user.mustChangePassword ? "/change-password" : homePath(session.ctx));
  const [{ ready }, { t }] = await Promise.all([searchParams, getTranslator()]);

  return (
    <AuthFrame title={t("auth.signIn")}>
      {ready ? <Banner status="success" title={t("auth.passwordReady")} /> : null}
      <LoginForm />
      <Text type="supporting" color="secondary">
        {t("auth.forgotPassword")}
      </Text>
    </AuthFrame>
  );
}
