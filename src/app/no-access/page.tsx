import { getTranslator } from "@/i18n/server";
import { requireSession } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { Button } from "@/ui/ds";
import { logoutAction } from "../(auth)/actions";

export default async function NoAccessPage() {
  const [, { t }] = await Promise.all([requireSession(), getTranslator()]);
  return (
    <AuthFrame title={t("auth.noAccess.title")} intro={t("auth.noAccess.intro")}>
      <form action={logoutAction}>
        <Button type="submit" label={t("topbar.signOut")} />
      </form>
    </AuthFrame>
  );
}
