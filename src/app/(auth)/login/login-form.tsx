"use client";

import { useActionState } from "react";
import { FormError, SubmitButton } from "@/ui/form-bits";
import { loginAction } from "../actions";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div>
        <label htmlFor="identifier" className="field-label">
          Email or username
        </label>
        <input id="identifier" name="identifier" className="field-input" autoComplete="username" required autoFocus />
      </div>
      <div>
        <label htmlFor="password" className="field-label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="field-input"
          autoComplete="current-password"
          required
        />
      </div>
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
