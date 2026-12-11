"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES } from "@/domain/maintenance-request";
import { categoryLabel, statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { VStack } from "./ds";
import { AreaField, DateField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField } from "./fields";
import type { FormAction } from "./form-state";

const MAX_FILE_BYTES = 15 * 1024 * 1024;

export type RequestBuilding = { id: string; name: string; elevators: { id: string; label: string }[] };

// The client's request, one column, in the order a person tells it: where,
// which elevator, what is wrong, how urgent, when it would suit them.
export function MaintenanceRequestForm({
  action,
  buildings,
  elevatorId,
  today,
  cancelHref,
}: {
  action: FormAction;
  cancelHref?: string;
  buildings: RequestBuilding[];
  // The earliest preferred date (YYYY-MM-DD).
  today: string;
  // Preselected when the form is opened from an elevator.
  elevatorId?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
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
  const urgencyOptions = Object.keys(REQUEST_URGENCIES).map((value) => ({ value, label: statusLabel(`urgency.${value}`, locale) }));

  return (
    <form
      action={(formData) => {
        for (const file of files) formData.append("attachments", file);
        formAction(formData);
      }}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("fs.where")} description={t("fs.where.desc")}>
            <FieldGrid>
              <SelectField
                name="buildingId"
                label={t("rec.building")}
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
                label={t("col.elevator")}
                options={elevators.map((entry) => ({ value: entry.id, label: entry.label }))}
                value={elevator}
                onChange={setElevator}
                placeholder={buildingId ? t("ui.choose") : t("rq.chooseBuildingFirst")}
                disabled={!buildingId}
                required
              />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("fs.what")} description={t("fs.what.desc")}>
            <FieldGrid>
              <SelectField name="category" label={t("rq.category")} options={categoryOptions} required />
              <SelectField name="urgency" label={t("rq.urgency")} options={urgencyOptions} defaultValue="normal" required />
            </FieldGrid>
            <AreaField name="description" label={t("rq.description")} rows={4} hint={t("rq.descriptionHint")} required />
            <FileInput
              label={t("rq.files")}
              description={t("rq.filesHint")}
              value={files}
              onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              isMultiple
              maxFiles={10}
              maxSize={MAX_FILE_BYTES}
              width="100%"
            />
          </FormSection>
          <FormSection title={t("fs.when")} description={t("fs.when.desc")}>
            <FieldGrid>
              <DateField name="preferredDate" label={t("rq.date")} hint={t("rq.dateHint")} min={today} required />
              <TextField name="preferredTime" label={t("rq.time")} hint={t("rf.timeHint")} />
            </FieldGrid>
          </FormSection>
        </FormSections>
        <FormActions note={t("rq.sendNote")} cancelHref={cancelHref}>
          <SubmitButton label={t("rq.send")} size="lg" />
        </FormActions>
      </VStack>
    </form>
  );
}
