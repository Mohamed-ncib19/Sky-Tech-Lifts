import type { Metadata } from "next";
import { requireSession } from "@/server/auth/session";
import { AuthFrame } from "@/ui/auth-frame";
import { logoutAction } from "../actions";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const session = await requireSession({ allowPendingPasswordChange: true });
  return (
    <AuthFrame
      title="Choose your own password"
      intro={
        session.user.mustChangePassword
          ? "Your current password was set by an administrator. Replace it before you continue."
          : undefined
      }
    >
      <ChangePasswordForm />
      <form action={logoutAction} className="mt-4">
        <button type="submit" className="text-sm text-steel-600 underline">
          Sign out instead
        </button>
      </form>
    </AuthFrame>
  );
}
