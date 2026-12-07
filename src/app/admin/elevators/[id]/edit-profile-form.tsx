"use client";

import { useActionState } from "react";
import { Grid, Text, VStack } from "@/ui/ds";
import { AreaField, DateField, FormMessages, SubmitButton, TextField, useResetKey } from "@/ui/fields";
import type { FormAction } from "@/ui/form-state";
import { formatDate } from "@/ui/format";

// Fields of the elevator profile the form touches (P3-001). Mirrors what
// getElevator returns, without importing server-only code into a client file.
type ElevatorProfile = {
  id: string;
  elevatorType: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  capacityKg: number | null;
  capacityPassengers: number | null;
  floorsServed: number | null;
  speedMps: string | null;
  installationDate: Date | null;
  warrantyStart: Date | null;
  warrantyEnd: Date | null;
  specifications: { name: string; value: string }[];
};

// Edits the technical profile of one elevator (P3-001): type, make, model,
// capacity, floors, speed, dates and the free "name: value" specifications.
// The action re-checks the session; the service checks the permission.
export function EditProfileForm({ action, elevator }: { action: FormAction; elevator: ElevatorProfile }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);

  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <input type="hidden" name="elevatorId" value={elevator.id} />
        <Grid key={resetKey} columns={{ minWidth: 200, max: 3, repeat: "fit" }} gap={4}>
          <TextField name="elevatorType" label="Type" defaultValue={elevator.elevatorType ?? undefined} hint="For example passenger, service, freight." />
          <TextField name="manufacturer" label="Manufacturer" defaultValue={elevator.manufacturer ?? undefined} />
          <TextField name="model" label="Model" defaultValue={elevator.model ?? undefined} />
          <TextField name="serialNumber" label="Serial number" defaultValue={elevator.serialNumber ?? undefined} />
          <TextField name="capacityKg" label="Capacity (kg)" inputMode="numeric" defaultValue={elevator.capacityKg?.toString() ?? undefined} />
          <TextField name="capacityPassengers" label="Capacity (passengers)" inputMode="numeric" defaultValue={elevator.capacityPassengers?.toString() ?? undefined} />
          <TextField name="floorsServed" label="Floors served" inputMode="numeric" defaultValue={elevator.floorsServed?.toString() ?? undefined} />
          <TextField name="speedMps" label="Speed (m/s)" inputMode="decimal" defaultValue={elevator.speedMps ?? undefined} hint="Metres per second." />
          <DateField name="installationDate" label="Installation date" defaultValue={formatDate(elevator.installationDate) ?? undefined} />
          <DateField name="warrantyStart" label="Warranty starts" defaultValue={formatDate(elevator.warrantyStart) ?? undefined} />
          <DateField name="warrantyEnd" label="Warranty ends" defaultValue={formatDate(elevator.warrantyEnd) ?? undefined} />
        </Grid>
        <VStack gap={4}>
          <Text weight="semibold">Specifications</Text>
          <Text type="supporting" color="secondary">
            One &ldquo;name: value&rdquo; per line, for example &lsquo;control panel: Schneider&rsquo;. Leave blank for none.
          </Text>
          <AreaField
            name="specifications"
            label="Specifications"
            defaultValue={elevator.specifications.map((s: { name: string; value: string }) => `${s.name}: ${s.value}`).join("\n") || undefined}
          />
        </VStack>
        <SubmitButton label="Save profile" />
      </VStack>
    </form>
  );
}
