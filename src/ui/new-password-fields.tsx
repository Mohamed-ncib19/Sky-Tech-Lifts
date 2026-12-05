import { TextField } from "./fields";

export function NewPasswordFields() {
  return (
    <>
      <TextField name="newPassword" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." />
      <TextField name="confirmPassword" label="New password again" type="password" autoComplete="new-password" />
    </>
  );
}
