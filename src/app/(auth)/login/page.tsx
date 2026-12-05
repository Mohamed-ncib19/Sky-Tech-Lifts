import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, homePath } from "@/modules/identity/session";
import { AuthFrame } from "@/ui/auth-frame";
import { Banner, Text } from "@/ui/ds";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await getSession();
  if (session) redirect(session.user.mustChangePassword ? "/change-password" : homePath(session.ctx));
  const { ready } = await searchParams;

  return (
    <AuthFrame title="Sign in">
      {ready ? <Banner status="success" title="Your password is set. Sign in with it now." /> : null}
      <LoginForm />
      <Text type="supporting" color="secondary">
        Forgot your password? Ask your administrator for a reset link.
      </Text>
    </AuthFrame>
  );
}
