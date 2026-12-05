import type { Metadata } from "next";
import { AuthFrame } from "@/ui/auth-frame";
import { SetPasswordForm } from "@/ui/set-password-form";
import { acceptInvitationAction } from "../../actions";

export const metadata: Metadata = { title: "Accept invitation" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  return (
    <AuthFrame title="Set up your account" intro="Choose the password you will sign in with.">
      <SetPasswordForm action={acceptInvitationAction.bind(null, token)} submitLabel="Create my password" />
    </AuthFrame>
  );
}
