import { requireSession } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { Button } from "@/ui/ds";
import { logoutAction } from "../(auth)/actions";

export default async function NoAccessPage() {
  await requireSession();
  return (
    <AuthFrame
      title="Your account has no role yet"
      intro="An administrator needs to give your account a role before you can use the application.">
      <form action={logoutAction}>
        <Button type="submit" label="Sign out" />
      </form>
    </AuthFrame>
  );
}
