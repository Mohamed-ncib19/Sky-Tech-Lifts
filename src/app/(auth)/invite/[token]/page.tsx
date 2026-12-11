import { AuthFrame } from "@/ui/auth-frame";
import { SetPasswordForm } from "@/ui/set-password-form";
import { acceptInvitationAction } from "../../actions";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.acceptInvite");

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { t } = await getTranslator();
  return (
    <AuthFrame title={t("auth.invite.title")} intro={t("auth.invite.intro")}>
      <SetPasswordForm action={acceptInvitationAction.bind(null, token)} submitLabel={t("auth.invite.submit")} />
    </AuthFrame>
  );
}
