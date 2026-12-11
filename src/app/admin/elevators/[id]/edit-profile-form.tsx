"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { VStack } from "@/ui/ds";
import { AreaField, DateField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField, useResetKey } from "@/ui/fields";
import { useElevatorTypes } from "@/ui/record-forms";
import type { FormAction } from "@/ui/form-state";

// Fields of the elevator profile the form touches (P3-001). Mirrors what
// getElevator returns, without importing server-only code into a client file.
type ElevatorProfile = {
  id: string;
  elevatorType: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  // Null also for a reader who may not see money; the form shows it only when `currency` is given.
  unitPrice: string | null;
  capacityKg: number | null;
  capacityPassengers: number | null;
  floorsServed: number | null;
  speedMps: string | null;
  installationDate: Date | null;
  warrantyStart: Date | null;
  warrantyEnd: Date | null;
  specifications: { name: string; value: string }[];
};

// A stored calendar day as the date field expects it (YYYY-MM-DD), not as it is
// displayed: a displayed date ("12 Dec 2026", "Not set") is not a value.
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : undefined);

// Edits the technical profile of one elevator (P3-001): type, make, model,
// capacity, floors, speed, dates and the free "name: value" specifications.
// The action re-checks the session; the service checks the permission.
export function EditProfileForm({ action, elevator, currency }: { action: FormAction; elevator: ElevatorProfile; currency?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  const { t } = usePreferences();
  const elevatorTypes = useElevatorTypes();

  return (
    <form action={formAction}>
      <VStack gap={5}>
        <FormMessages state={state} />
        <input type="hidden" name="elevatorId" value={elevator.id} />
        <VStack key={resetKey} gap={6}>
          <FormSections>
            <FormSection title={t("fs.equipment")}>
              <FieldGrid>
                <SelectField name="elevatorType" label={t("elevator.type")} options={elevatorTypes} defaultValue={elevator.elevatorType ?? undefined} placeholder={t("elevator.typeChoose")} />
                <TextField name="manufacturer" label={t("elevator.manufacturer")} defaultValue={elevator.manufacturer} />
                <TextField name="model" label={t("elevator.model")} defaultValue={elevator.model} />
                <TextField name="serialNumber" label={t("elevator.serial")} defaultValue={elevator.serialNumber} hint={t("elevator.serialHint")} />
                {currency ? (
                  <TextField
                    name="unitPrice"
                    label={t("elevator.price", { currency })}
                    defaultValue={elevator.unitPrice}
                    hint={t("elevator.priceHint")}
                    inputMode="decimal"
                    placeholder="0.000"
                  />
                ) : null}
              </FieldGrid>
            </FormSection>
            <FormSection title={t("fs.performance")}>
              <FieldGrid>
                <TextField name="capacityKg" label={t("elevator.capacityKg")} inputMode="numeric" defaultValue={elevator.capacityKg?.toString()} />
                <TextField name="capacityPassengers" label={t("elevator.capacityPassengers")} inputMode="numeric" defaultValue={elevator.capacityPassengers?.toString()} />
                <TextField name="floorsServed" label={t("elevator.floorsServed")} inputMode="numeric" defaultValue={elevator.floorsServed?.toString()} />
                <TextField name="speedMps" label={t("elevator.speedMps")} inputMode="decimal" defaultValue={elevator.speedMps} hint={t("elevator.speedHint")} />
              </FieldGrid>
            </FormSection>
            <FormSection title={t("fs.dates")}>
              <DateField name="installationDate" label={t("elevator.installedOn")} defaultValue={day(elevator.installationDate)} />
              <FieldGrid>
                <DateField name="warrantyStart" label={t("elevator.warrantyStart")} defaultValue={day(elevator.warrantyStart)} />
                <DateField name="warrantyEnd" label={t("elevator.warrantyEnd")} defaultValue={day(elevator.warrantyEnd)} />
              </FieldGrid>
            </FormSection>
            <FormSection title={t("elevator.specifications")}>
              <AreaField
                name="specifications"
                label={t("elevator.specifications")}
                rows={4}
                hint={t("elevator.specificationsHint")}
                defaultValue={elevator.specifications.map((spec) => `${spec.name}: ${spec.value}`).join("\n") || undefined}
              />
            </FormSection>
          </FormSections>
        </VStack>
        <FormActions note={t("elevator.auditNote")}>
          <SubmitButton label={t("elevator.save")} />
        </FormActions>
      </VStack>
    </form>
  );
}
