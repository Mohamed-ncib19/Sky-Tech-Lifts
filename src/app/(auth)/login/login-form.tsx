"use client";

import { useActionState } from "react";
import { VStack } from "@/ui/ds";
import { FormMessages, SubmitButton, TextField } from "@/ui/fields";
import { loginAction } from "../actions";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <TextField name="identifier" label="Email or username" autoComplete="username" autoFocus />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" />
        <SubmitButton label="Sign in" wide />
      </VStack>
    </form>
  );
}
