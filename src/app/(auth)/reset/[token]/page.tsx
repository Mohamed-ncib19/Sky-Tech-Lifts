import { AuthFrame } from "@/ui/auth-frame";
import { SetPasswordForm } from "@/ui/set-password-form";
import { resetPasswordAction } from "../../actions";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.resetPassword");

export default async function ResetPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  const { t } = await getTranslator();
  return (
    <AuthFrame title={t("auth.reset.title")} intro={t("auth.reset.intro")}>
      <SetPasswordForm action={resetPasswordAction.bind(null, token)} submitLabel={t("auth.reset.submit")} />
    </AuthFrame>
  );
}
