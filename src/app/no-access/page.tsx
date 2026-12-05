import { requireSession } from "@/server/auth/session";
import { AuthFrame } from "@/ui/auth-frame";
import { logoutAction } from "../(auth)/actions";

export default async function NoAccessPage() {
  await requireSession();
  return (
    <AuthFrame
      title="Your account has no role yet"
      intro="An administrator needs to give your account a role before you can use the application."
    >
      <form action={logoutAction}>
        <button type="submit" className="btn-quiet">
          Sign out
        </button>
      </form>
    </AuthFrame>
  );
}
