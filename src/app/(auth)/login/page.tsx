import { redirect } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { getSession, homePath } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { Banner, Text } from "@/ui/ds";
import { ForgetFieldCopies } from "@/ui/field-offline";
import { LoginForm } from "./login-form";

export const generateMetadata = pageTitle("auth.signIn");

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await getSession();
  if (session) redirect(session.user.mustChangePassword ? "/change-password" : homePath(session.ctx));
  const [{ ready }, { t }] = await Promise.all([searchParams, getTranslator()]);

  return (
    <AuthFrame title={t("auth.signIn")}>
      <ForgetFieldCopies />
      {ready ? <Banner status="success" title={t("auth.passwordReady")} /> : null}
      <LoginForm />
      <Text type="supporting" color="secondary">
        {t("auth.forgotPassword")}
      </Text>
    </AuthFrame>
  );
}
