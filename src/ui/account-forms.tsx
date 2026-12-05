"use client";

import { useActionState, useState } from "react";
import type { AccountFormState } from "@/app/admin/employees/actions";
import { ROLES, type RoleKey } from "@/domain/permissions";
import { SubmitButton } from "./form-bits";

type Action = (previous: AccountFormState, formData: FormData) => Promise<AccountFormState>;

export function Result({ state }: { state: AccountFormState }) {
  return (
    <div role="status" aria-live="polite">
      {state?.error ? <p className="notice-error">{state.error}</p> : null}
      {state?.ok ? <p className="notice-ok">{state.ok}</p> : null}
      {state?.link ? (
        <p className="mt-2 break-all rounded-md border border-steel-200 bg-steel-50 px-3 py-2 text-sm" data-testid="one-time-link">
          {state.link}
        </p>
      ) : null}
    </div>
  );
}

function RoleCheckboxes({ grantable, selected }: { grantable: RoleKey[]; selected: RoleKey[] }) {
  return (
    <fieldset>
      <legend className="field-label">Roles</legend>
      <div className="mt-1 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {grantable.map((role) => (
          <label key={role} className="flex min-h-9 items-center gap-2">
            <input type="checkbox" name="roles" value={role} defaultChecked={selected.includes(role)} className="h-4 w-4" />
            {ROLES[role]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TextField(props: { name: string; label: string; defaultValue?: string | null; type?: string; required?: boolean; hint?: string }) {
  return (
    <div>
      <label htmlFor={props.name} className="field-label">
        {props.label}
      </label>
      <input
        id={props.name}
        name={props.name}
        type={props.type ?? "text"}
        defaultValue={props.defaultValue ?? ""}
        required={props.required}
        className="field-input"
        aria-describedby={props.hint ? `${props.name}-hint` : undefined}
      />
      {props.hint ? (
        <p id={`${props.name}-hint`} className="mt-1 text-sm text-steel-600">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}

export function CreateEmployeeForm({ action, grantable }: { action: Action; grantable: RoleKey[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const [access, setAccess] = useState<"invitation" | "password">("invitation");
  return (
    <form action={formAction} className="space-y-4">
      <Result state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="fullName" label="Full name" required />
        <TextField name="email" label="Email" type="email" required />
        <TextField name="username" label="Username (optional)" hint="An alternative to the email for signing in." />
        <TextField name="phone" label="Phone" type="tel" />
        <TextField name="jobTitle" label="Job title" />
      </div>
      <RoleCheckboxes grantable={grantable} selected={["project_chief"]} />
      <fieldset>
        <legend className="field-label">How they get access</legend>
        <label className="mt-1 flex min-h-9 items-center gap-2">
          <input type="radio" name="access" value="invitation" checked={access === "invitation"} onChange={() => setAccess("invitation")} className="h-4 w-4" />
          Invitation link: they choose their own password
        </label>
        <label className="flex min-h-9 items-center gap-2">
          <input type="radio" name="access" value="password" checked={access === "password"} onChange={() => setAccess("password")} className="h-4 w-4" />
          Initial password: you set it, they must change it at first sign-in
        </label>
      </fieldset>
      {access === "password" ? (
        <TextField name="password" label="Initial password" type="password" required hint="At least 10 characters." />
      ) : null}
      <SubmitButton pendingLabel="Creating…" className="btn-primary">
        Create account
      </SubmitButton>
    </form>
  );
}

export function ProfileForm({
  action,
  profile,
}: {
  action: Action;
  profile: { fullName: string; phone: string | null; jobTitle: string | null; employeeCode: string | null; qualifications: string | null; notes: string | null };
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <Result state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="fullName" label="Full name" defaultValue={profile.fullName} required />
        <TextField name="phone" label="Phone" type="tel" defaultValue={profile.phone} />
        <TextField name="jobTitle" label="Job title" defaultValue={profile.jobTitle} />
        <TextField name="employeeCode" label="Employee code" defaultValue={profile.employeeCode} />
      </div>
      <div>
        <label htmlFor="qualifications" className="field-label">
          Qualifications
        </label>
        <textarea id="qualifications" name="qualifications" rows={3} defaultValue={profile.qualifications ?? ""} className="field-input" />
      </div>
      <div>
        <label htmlFor="notes" className="field-label">
          Notes
        </label>
        <textarea id="notes" name="notes" rows={3} defaultValue={profile.notes ?? ""} className="field-input" />
      </div>
      <SubmitButton pendingLabel="Saving…" className="btn-primary">
        Save profile
      </SubmitButton>
    </form>
  );
}

export function RolesForm({ action, grantable, selected }: { action: Action; grantable: RoleKey[]; selected: RoleKey[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <Result state={state} />
      <RoleCheckboxes grantable={grantable} selected={selected} />
      <SubmitButton pendingLabel="Saving…" className="btn-quiet">
        Save roles
      </SubmitButton>
    </form>
  );
}

export function TemporaryPasswordForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-3">
      <Result state={state} />
      <TextField name="password" label="Temporary password" type="password" required hint="At least 10 characters. Their current sessions end." />
      <SubmitButton pendingLabel="Saving…" className="btn-quiet">
        Set temporary password
      </SubmitButton>
    </form>
  );
}

// A form with a single button and a result message (reset link, activate, deactivate).
export function OneButtonForm({
  action,
  label,
  pendingLabel,
  danger,
}: {
  action: () => Promise<AccountFormState>;
  label: string;
  pendingLabel: string;
  danger?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-3">
      <Result state={state} />
      <SubmitButton pendingLabel={pendingLabel} className={danger ? "btn-danger" : "btn-quiet"}>
        {label}
      </SubmitButton>
    </form>
  );
}

// Activate / deactivate. One form that stays mounted while the status changes,
// so the confirmation message remains visible after the page refreshes.
export function AccountStatusForm({ action, status }: { action: Action; status: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const deactivated = status === "deactivated";
  return (
    <form action={formAction} className="space-y-3">
      <Result state={state} />
      {deactivated ? null : (
        <p className="text-steel-600">
          Deactivating signs this person out everywhere and blocks new sign-ins. Their history is kept.
        </p>
      )}
      <input type="hidden" name="active" value={deactivated ? "true" : "false"} />
      <SubmitButton
        pendingLabel={deactivated ? "Activating…" : "Deactivating…"}
        className={deactivated ? "btn-quiet" : "btn-danger"}
      >
        {deactivated ? "Activate account" : "Deactivate account"}
      </SubmitButton>
    </form>
  );
}
