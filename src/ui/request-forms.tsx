"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES } from "@/domain/maintenance-request";
import { categoryLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Grid, Text, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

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
  const { locale } = usePreferences();
  const fr = locale === "fr";
  const preselected = buildings.find((building) => building.elevators.some((elevator) => elevator.id === elevatorId));
  const first = preselected ?? (buildings.length === 1 ? buildings[0] : undefined);
  const [buildingId, setBuildingId] = useState(first?.id ?? "");
  const [elevator, setElevator] = useState(preselected ? (elevatorId ?? "") : first?.elevators.length === 1 ? first.elevators[0].id : "");
  const [files, setFiles] = useState<File[]>([]);
  const elevators = buildings.find((building) => building.id === buildingId)?.elevators ?? [];

  const categoryOptions = Object.keys(REQUEST_CATEGORIES).map((value) => ({
    value,
    label: categoryLabel(value, locale),
  }));
  const urgencyLabelsFr: Record<string, string> = {
    low: "Faible",
    normal: "Normale",
    high: "Haute",
    emergency: "Urgence absolue",
  };
  const urgencyOptions = Object.entries(REQUEST_URGENCIES).map(([value, enLabel]) => ({
    value,
    label: fr ? (urgencyLabelsFr[value] ?? enLabel) : enLabel,
  }));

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
            label={fr ? "Immeuble" : "Building"}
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
            label={fr ? "Ascenseur" : "Elevator"}
            options={elevators.map((entry) => ({ value: entry.id, label: entry.label }))}
            value={elevator}
            onChange={setElevator}
            placeholder={buildingId ? (fr ? "Choisir…" : "Choose…") : fr ? "Choisissez d'abord un immeuble" : "Choose a building first"}
            disabled={!buildingId}
            required
          />
          <SelectField name="category" label={fr ? "Nature de la demande" : "What do you need?"} options={categoryOptions} required />
          <SelectField name="urgency" label={fr ? "Niveau d'urgence" : "How urgent is it?"} options={urgencyOptions} defaultValue="normal" required />
        </Grid>
        <AreaField
          name="description"
          label={fr ? "Décrivez le problème ou le besoin" : "Describe the problem or the service"}
          rows={4}
          hint={fr ? "Ce qui se passe, à quel étage, depuis quand." : "What happens, on which floor, since when."}
          required
        />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField
            name="preferredDate"
            label={fr ? "Date souhaitée" : "Preferred date"}
            hint={fr ? "Votre préférence. Le rendez-vous sera confirmé après examen." : "Your wish. The appointment is confirmed after review."}
            min={today}
            required
          />
          <TextField name="preferredTime" label={fr ? "Heure souhaitée" : "Preferred time"} hint={fr ? "Optionnel, par ex. 09:30." : "Optional, for example 09:30."} />
        </Grid>
        <FileInput
          label={fr ? "Photos ou documents" : "Photos or documents"}
          description={fr ? "Optionnel. Jusqu'à 10 fichiers : JPEG, PNG, WebP ou PDF." : "Optional. Up to 10 files: JPEG, PNG, WebP or PDF."}
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          isMultiple
          maxFiles={10}
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <VStack gap={2}>
          <SubmitButton label={fr ? "Envoyer la demande" : "Send request"} wide size="lg" />
          <Text type="supporting" color="secondary">
            {fr
              ? "Vous obtenez une référence immédiatement et pouvez suivre l'avancement ici."
              : "You get a reference at once and can follow the request here."}
          </Text>
        </VStack>
      </VStack>
    </form>
  );
}
