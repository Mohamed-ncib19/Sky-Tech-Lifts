import type { Metadata } from "next";
import { AuthFrame } from "@/ui/auth-frame";
import { SetPasswordForm } from "@/ui/set-password-form";
import { resetPasswordAction } from "../../actions";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  return (
    <AuthFrame title="Choose a new password">
      <SetPasswordForm action={resetPasswordAction.bind(null, token)} submitLabel="Save new password" />
    </AuthFrame>
  );
}
