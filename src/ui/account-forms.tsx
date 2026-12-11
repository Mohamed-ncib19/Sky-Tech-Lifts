"use client";

import { useActionState, useState } from "react";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { type RoleKey } from "@/domain/permissions";
import { CHIEF_SERVICE, SERVICE_ROLES, SERVICES, SPECIALTIES, type Service, type Specialty } from "@/domain/services";
import { labelFor, roleLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Grid, Text, VStack } from "./ds";
import { AreaField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField, useResetKey } from "./fields";
import type { FormAction, FormState } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;

type Placement = { service: Service | null; specialty: Specialty | null };

// Roles as checkboxes, posted as repeated "roles" values, then the service the
// person works in ("service") and, in montage, their trade ("specialty"). A
// chief role decides the service; a technician picks one.
function RoleCheckboxes({
  grantable,
  selected,
  placement,
  hideLabel,
}: {
  grantable: RoleKey[];
  selected: RoleKey[];
  placement: Placement;
  hideLabel?: boolean;
}) {
  const [chosen, setChosen] = useState<RoleKey[]>(selected.filter((role) => grantable.includes(role)));
  const [picked, setPicked] = useState<string>(placement.service ?? "");
  const [specialty, setSpecialty] = useState<string>(placement.specialty ?? "");
  const { locale, t } = usePreferences();
  const headed = [...new Set(chosen.map((role) => CHIEF_SERVICE[role]).filter(Boolean))] as Service[];
  const inService = chosen.some((role) => SERVICE_ROLES.includes(role)) || picked !== "";
  const service = headed.length === 1 ? headed[0] : picked;
  const serviceName = (value: string) => labelFor("service", value, locale);
  return (
    <VStack gap={4}>
    <VStack gap={2} role="group" aria-label={t("col.roles")}>
      {hideLabel ? null : <Text type="label">{t("col.roles")}</Text>}
      <Grid columns={TWO_COLUMNS} gap={2}>
        {grantable.map((role) => (
          <CheckboxInput
            key={role}
            label={roleLabel(role, locale)}
            value={chosen.includes(role)}
            onChange={(checked) => setChosen(checked ? [...chosen, role] : chosen.filter((r) => r !== role))}
          />
        ))}
      </Grid>
      {chosen.map((role) => (
        <input key={role} type="hidden" name="roles" value={role} />
      ))}
    </VStack>
      {inService ? (
        headed.length === 1 ? (
          <Text color="secondary">{t("acct.serviceFromRole", { service: serviceName(headed[0]) })}</Text>
        ) : (
          <SelectField
            name="servicePick"
            label={t("acct.service")}
            options={SERVICES.map((value) => ({ value, label: serviceName(value) }))}
            value={picked}
            onChange={setPicked}
            hint={headed.length > 1 ? t("acct.oneChiefRole") : t("acct.serviceHint")}
            required={chosen.some((role) => SERVICE_ROLES.includes(role))}
          />
        )
      ) : null}
      <input type="hidden" name="service" value={inService ? service : ""} />
      {inService && service === "montage" ? (
        <RadioList label={t("acct.specialty")} orientation="horizontal" htmlName="specialty" value={specialty} onChange={setSpecialty}>
          {SPECIALTIES.map((value) => (
            <RadioListItem key={value} value={value} label={labelFor("specialty", value, locale)} />
          ))}
        </RadioList>
      ) : null}
    </VStack>
  );
}

export function CreateEmployeeForm({ action, grantable, cancelHref }: { action: FormAction; grantable: RoleKey[]; cancelHref?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const [access, setAccess] = useState("invitation");
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("fs.identity")} description={t("fs.identity.desc")}>
            <FieldGrid>
              <TextField name="fullName" label={t("rec.fullName")} required />
              <TextField name="jobTitle" label={t("acct.jobTitle")} />
              <TextField name="email" label={t("form.email")} type="email" required />
              <TextField name="phone" label={t("form.phone")} type="tel" />
            </FieldGrid>
            <TextField name="username" label={t("acct.username")} hint={t("acct.usernameHint")} />
          </FormSection>
          <FormSection title={t("acct.rolesAndService")} description={t("fs.roles.desc")}>
            <RoleCheckboxes grantable={grantable} selected={["project_chief"]} placement={{ service: "montage", specialty: null }} hideLabel />
          </FormSection>
          <FormSection title={t("acct.access")} description={t("fs.access.desc")}>
            <RadioList label={t("acct.access")} isLabelHidden htmlName="access" value={access} onChange={setAccess}>
              <RadioListItem value="invitation" label={t("acct.accessInvite")} />
              <RadioListItem value="password" label={t("acct.accessPassword")} />
            </RadioList>
            {access === "password" ? (
              <TextField name="password" label={t("acct.initialPassword")} type="password" required hint={t("acct.passwordHint")} />
            ) : null}
          </FormSection>
        </FormSections>
        <FormActions cancelHref={cancelHref}>
          <SubmitButton label={t("acct.create")} />
        </FormActions>
      </VStack>
    </form>
  );
}

// A person of a customer who will use the client portal: who they are, which
// buildings they see, and how they get in.
export function ClientUserForm({ action, buildings }: { action: FormAction; buildings: { id: string; name: string }[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const [scope, setScope] = useState("all");
  const [chosen, setChosen] = useState<string[]>([]);
  const [access, setAccess] = useState("invitation");
  return (
    <form action={formAction}>
      <VStack gap={5}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label={t("rec.fullName")} required />
          <TextField name="email" label={t("form.email")} type="email" required />
          <TextField name="position" label={t("rec.position")} hint={t("acct.positionHint")} />
          <TextField name="phone" label={t("form.phone")} type="tel" />
        </Grid>
        <RadioList label={t("acct.buildingsSeen")} value={scope} onChange={setScope}>
          <RadioListItem value="all" label={t("acct.allBuildings")} />
          <RadioListItem value="some" label={t("acct.someBuildings")} />
        </RadioList>
        {scope === "some" ? (
          <VStack gap={2} role="group" aria-label={t("col.buildings")}>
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
        <RadioList label={t("acct.access")} htmlName="access" value={access} onChange={setAccess}>
          <RadioListItem value="invitation" label={t("acct.accessInvite")} />
          <RadioListItem value="password" label={t("acct.accessPassword")} />
        </RadioList>
        {access === "password" ? (
          <TextField name="password" label={t("acct.initialPassword")} type="password" required hint={t("acct.passwordHint")} />
        ) : null}
        <SubmitButton label={t("acct.createPortal")} />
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
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label={t("rec.fullName")} defaultValue={profile.fullName} required />
          <TextField name="phone" label={t("form.phone")} type="tel" defaultValue={profile.phone} />
          <TextField name="jobTitle" label={t("acct.jobTitle")} defaultValue={profile.jobTitle} />
          <TextField name="employeeCode" label={t("acct.employeeCode")} defaultValue={profile.employeeCode} />
        </Grid>
        <AreaField name="qualifications" label={t("acct.qualifications")} defaultValue={profile.qualifications} />
        <AreaField name="notes" label={t("common.notes")} defaultValue={profile.notes} />
        <SubmitButton label={t("acct.saveProfile")} />
      </VStack>
    </form>
  );
}

export function RolesForm({
  action,
  grantable,
  selected,
  placement,
}: {
  action: FormAction;
  grantable: RoleKey[];
  selected: RoleKey[];
  placement: Placement;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <RoleCheckboxes grantable={grantable} selected={selected} placement={placement} />
        <SubmitButton label={t("acct.saveRoles")} variant="secondary" />
      </VStack>
    </form>
  );
}

export function TemporaryPasswordForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <TextField
          key={resetKey}
          name="password"
          label={t("acct.tempPassword")}
          type="password"
          hint={t("acct.tempPasswordHint")}
        />
        <SubmitButton label={t("acct.setTempPassword")} variant="secondary" />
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
  const { t } = usePreferences();
  const deactivated = status === "deactivated";
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        {deactivated ? null : (
          <Text color="secondary">
            {t("acct.deactivateNote")}
          </Text>
        )}
        <input type="hidden" name="active" value={deactivated ? "true" : "false"} />
        <SubmitButton
          label={deactivated ? t("acct.activate") : t("acct.deactivate")}
          variant={deactivated ? "secondary" : "destructive"}
        />
      </VStack>
    </form>
  );
}
