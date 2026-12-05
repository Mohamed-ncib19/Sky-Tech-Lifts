"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES } from "@/domain/maintenance-request";
import { Grid, Text, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export type RequestBuilding = { id: string; name: string; elevators: { id: string; label: string }[] };

// The client's request, one column, in the order a person tells it: where,
// which elevator, what is wrong, how urgent, when it would suit them.
export function MaintenanceRequestForm({
  action,
  buildings,
  elevatorId,
  today,
}: {
  action: FormAction;
  buildings: RequestBuilding[];
  // The earliest preferred date (YYYY-MM-DD).
  today: string;
  // Preselected when the form is opened from an elevator.
  elevatorId?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const preselected = buildings.find((building) => building.elevators.some((elevator) => elevator.id === elevatorId));
  const first = preselected ?? (buildings.length === 1 ? buildings[0] : undefined);
  const [buildingId, setBuildingId] = useState(first?.id ?? "");
  const [elevator, setElevator] = useState(preselected ? (elevatorId ?? "") : first?.elevators.length === 1 ? first.elevators[0].id : "");
  const [files, setFiles] = useState<File[]>([]);
  const elevators = buildings.find((building) => building.id === buildingId)?.elevators ?? [];

  return (
    <form
      action={(formData) => {
        for (const file of files) formData.append("attachments", file);
        formAction(formData);
      }}>
      <VStack gap={5}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <SelectField
            name="buildingId"
            label="Building"
            options={buildings.map((building) => ({ value: building.id, label: building.name }))}
            value={buildingId}
            onChange={(next) => {
              setBuildingId(next);
              const of = buildings.find((building) => building.id === next)?.elevators ?? [];
              setElevator(of.length === 1 ? of[0].id : "");
            }}
            required
          />
          <SelectField
            key={buildingId}
            name="elevatorId"
            label="Elevator"
            options={elevators.map((entry) => ({ value: entry.id, label: entry.label }))}
            value={elevator}
            onChange={setElevator}
            placeholder={buildingId ? "Choose…" : "Choose a building first"}
            disabled={!buildingId}
            required
          />
          <SelectField name="category" label="What do you need?" options={options(REQUEST_CATEGORIES)} required />
          <SelectField name="urgency" label="How urgent is it?" options={options(REQUEST_URGENCIES)} defaultValue="normal" required />
        </Grid>
        <AreaField
          name="description"
          label="Describe the problem or the service"
          rows={4}
          hint="What happens, on which floor, since when."
          required
        />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField
            name="preferredDate"
            label="Preferred date"
            hint="Your wish. The appointment is confirmed after review."
            min={today}
            required
          />
          <TextField name="preferredTime" label="Preferred time" hint="Optional, for example 09:30." />
        </Grid>
        <FileInput
          label="Photos or documents"
          description="Optional. Up to 10 files: JPEG, PNG, WebP or PDF."
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          isMultiple
          maxFiles={10}
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <VStack gap={2}>
          <SubmitButton label="Send request" wide size="lg" />
          <Text type="supporting" color="secondary">
            You get a reference at once and can follow the request here.
          </Text>
        </VStack>
      </VStack>
    </form>
  );
}
