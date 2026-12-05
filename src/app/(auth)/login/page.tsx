import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, homePath } from "@/server/auth/session";
import { AuthFrame } from "@/ui/auth-frame";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await getSession();
  if (session) redirect(session.user.mustChangePassword ? "/change-password" : homePath(session.ctx));
  const { ready } = await searchParams;

  return (
    <AuthFrame title="Sign in">
      {ready ? <p className="notice-ok mb-4">Your password is set. Sign in with it now.</p> : null}
      <LoginForm />
      <p className="mt-6 text-sm text-steel-600">
        Forgot your password? Ask your administrator for a reset link.
      </p>
    </AuthFrame>
  );
}
