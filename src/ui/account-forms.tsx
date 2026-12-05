"use client";

import { useActionState, useState } from "react";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { ROLES, type RoleKey } from "@/domain/permissions";
import { Grid, Text, VStack } from "./ds";
import { AreaField, FormMessages, SubmitButton, TextField, useResetKey } from "./fields";
import type { FormAction, FormState } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;

// Roles as checkboxes. The chosen roles are posted as repeated "roles" values.
function RoleCheckboxes({ grantable, selected }: { grantable: RoleKey[]; selected: RoleKey[] }) {
  const [chosen, setChosen] = useState<RoleKey[]>(selected.filter((role) => grantable.includes(role)));
  return (
    <VStack gap={2} role="group" aria-label="Roles">
      <Text type="label">Roles</Text>
      <Grid columns={TWO_COLUMNS} gap={2}>
        {grantable.map((role) => (
          <CheckboxInput
            key={role}
            label={ROLES[role]}
            value={chosen.includes(role)}
            onChange={(checked) => setChosen(checked ? [...chosen, role] : chosen.filter((r) => r !== role))}
          />
        ))}
      </Grid>
      {chosen.map((role) => (
        <input key={role} type="hidden" name="roles" value={role} />
      ))}
    </VStack>
  );
}

export function CreateEmployeeForm({ action, grantable }: { action: FormAction; grantable: RoleKey[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const [access, setAccess] = useState("invitation");
  return (
    <form action={formAction}>
      <VStack gap={5}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label="Full name" required />
          <TextField name="email" label="Email" type="email" required />
          <TextField name="username" label="Username" hint="Optional. An alternative to the email for signing in." />
          <TextField name="phone" label="Phone" type="tel" />
          <TextField name="jobTitle" label="Job title" />
        </Grid>
        <RoleCheckboxes grantable={grantable} selected={["project_chief"]} />
        <RadioList label="How they get access" htmlName="access" value={access} onChange={setAccess}>
          <RadioListItem value="invitation" label="Invitation link: they choose their own password" />
          <RadioListItem value="password" label="Initial password: you set it, they must change it at first sign-in" />
        </RadioList>
        {access === "password" ? (
          <TextField name="password" label="Initial password" type="password" required hint="At least 10 characters." />
        ) : null}
        <SubmitButton label="Create account" />
      </VStack>
    </form>
  );
}

// A person of a customer who will use the client portal: who they are, which
// buildings they see, and how they get in.
export function ClientUserForm({ action, buildings }: { action: FormAction; buildings: { id: string; name: string }[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const [scope, setScope] = useState("all");
  const [chosen, setChosen] = useState<string[]>([]);
  const [access, setAccess] = useState("invitation");
  return (
    <form action={formAction}>
      <VStack gap={5}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label="Full name" required />
          <TextField name="email" label="Email" type="email" required />
          <TextField name="position" label="Position" hint="For example facility manager." />
          <TextField name="phone" label="Phone" type="tel" />
        </Grid>
        <RadioList label="Buildings they see" value={scope} onChange={setScope}>
          <RadioListItem value="all" label="All buildings of this customer, also future ones" />
          <RadioListItem value="some" label="Only the buildings chosen below" />
        </RadioList>
        {scope === "some" ? (
          <VStack gap={2} role="group" aria-label="Buildings">
            {buildings.map((building) => (
              <CheckboxInput
                key={building.id}
                label={building.name}
                value={chosen.includes(building.id)}
                onChange={(checked) => setChosen(checked ? [...chosen, building.id] : chosen.filter((id) => id !== building.id))}
              />
            ))}
            {chosen.map((id) => (
              <input key={id} type="hidden" name="buildingIds" value={id} />
            ))}
          </VStack>
        ) : null}
        <input type="hidden" name="scope" value={scope} />
        <RadioList label="How they get access" htmlName="access" value={access} onChange={setAccess}>
          <RadioListItem value="invitation" label="Invitation link: they choose their own password" />
          <RadioListItem value="password" label="Initial password: you set it, they must change it at first sign-in" />
        </RadioList>
        {access === "password" ? (
          <TextField name="password" label="Initial password" type="password" required hint="At least 10 characters." />
        ) : null}
        <SubmitButton label="Create portal account" />
      </VStack>
    </form>
  );
}

export function ProfileForm({
  action,
  profile,
}: {
  action: FormAction;
  profile: {
    fullName: string;
    phone: string | null;
    jobTitle: string | null;
    employeeCode: string | null;
    qualifications: string | null;
    notes: string | null;
  };
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label="Full name" defaultValue={profile.fullName} required />
          <TextField name="phone" label="Phone" type="tel" defaultValue={profile.phone} />
          <TextField name="jobTitle" label="Job title" defaultValue={profile.jobTitle} />
          <TextField name="employeeCode" label="Employee code" defaultValue={profile.employeeCode} />
        </Grid>
        <AreaField name="qualifications" label="Qualifications" defaultValue={profile.qualifications} />
        <AreaField name="notes" label="Notes" defaultValue={profile.notes} />
        <SubmitButton label="Save profile" />
      </VStack>
    </form>
  );
}

export function RolesForm({ action, grantable, selected }: { action: FormAction; grantable: RoleKey[]; selected: RoleKey[] }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <RoleCheckboxes grantable={grantable} selected={selected} />
        <SubmitButton label="Save roles" variant="secondary" />
      </VStack>
    </form>
  );
}

export function TemporaryPasswordForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <TextField
          key={resetKey}
          name="password"
          label="Temporary password"
          type="password"
          hint="At least 10 characters. Their current sessions end."
        />
        <SubmitButton label="Set temporary password" variant="secondary" />
      </VStack>
    </form>
  );
}

// A form with a single button and a result message (reset link).
export function OneButtonForm({ action, label }: { action: () => Promise<FormState>; label: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <SubmitButton label={label} variant="secondary" />
      </VStack>
    </form>
  );
}

// Activate / deactivate. One form that stays mounted while the status changes,
// so the confirmation message remains visible after the page refreshes.
export function AccountStatusForm({ action, status }: { action: FormAction; status: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const deactivated = status === "deactivated";
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        {deactivated ? null : (
          <Text color="secondary">
            Deactivating signs this person out everywhere and blocks new sign-ins. Their history is kept.
          </Text>
        )}
        <input type="hidden" name="active" value={deactivated ? "true" : "false"} />
        <SubmitButton
          label={deactivated ? "Activate account" : "Deactivate account"}
          variant={deactivated ? "secondary" : "destructive"}
        />
      </VStack>
    </form>
  );
}
