"use client";

import { useActionState, useRef, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { PHOTO_PHASES, REPORT_OUTCOMES, type ReportOutcome } from "@/domain/maintenance-report";
import { labelFor } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField, useResetKey, type Option } from "./fields";
import { useDraftKeeper } from "./field-offline";
import type { FormAction } from "./form-state";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const listOf = (group: "outcome" | "photoPhase", record: Record<string, string>, locale: "en" | "fr"): Option[] =>
  Object.entries(record).map(([value, label]) => ({ value, label: labelFor(group, value, locale, label) }));
const TIME = /^(\d{1,2}):(\d{2})$/;

// The report of a visit, written by the person who carries it out. "Save
// draft" keeps what is typed; "Send report" also hands it to the
// administration, after which it can no longer be changed.
export function ReportForm({
  action,
  report,
  draftKey,
}: {
  action: FormAction;
  report: { workPerformed: string | null; technicalFindings: string | null; recommendations: string | null; outcome: ReportOutcome | null };
  // Where what is typed is kept on the phone until the server has it.
  draftKey?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const intent = useRef<"save" | "send">("send");
  const form = useRef<HTMLFormElement>(null);
  useDraftKeeper(draftKey ?? "report", form, Boolean(state?.ok));
  return (
    <form
      ref={form}
      action={(formData) => {
        formData.set("intent", intent.current);
        // The end time is typed in the person's own time zone; the browser knows it.
        const match = TIME.exec(String(formData.get("endedTime") ?? "").trim());
        if (match) {
          const ended = new Date();
          ended.setHours(Number(match[1]), Number(match[2]), 0, 0);
          formData.set("endedAt", ended.toISOString());
        }
        formAction(formData);
      }}>
      <VStack gap={4}>
        <AreaField name="workPerformed" label={t("rf.work")} defaultValue={report.workPerformed} rows={3} required />
        <AreaField name="technicalFindings" label={t("rf.findings")} defaultValue={report.technicalFindings} rows={2} hint={t("rf.findingsHint")} />
        <AreaField name="recommendations" label={t("rf.recommendations")} defaultValue={report.recommendations} rows={2} hint={t("rf.recommendationsHint")} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <SelectField name="outcome" label={t("rf.outcome")} options={listOf("outcome", REPORT_OUTCOMES, locale)} defaultValue={report.outcome ?? undefined} placeholder={t("ui.choose")} required />
          <TextField name="endedTime" label={t("rf.endedAt")} hint={t("rf.endedAtHint")} />
        </Grid>
        <FormMessages state={state} />
        <VStack gap={2}>
          <Button type="submit" label={t("rf.send")} variant="primary" size="lg" onClick={() => (intent.current = "send")} />
          <Button type="submit" label={t("rf.saveDraft")} variant="secondary" onClick={() => (intent.current = "save")} />
        </VStack>
      </VStack>
    </form>
  );
}

// One part replaced or consumed.
export function PartForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4} key={resetKey}>
        <FormMessages state={state} />
        <TextField name="name" label={t("rf.part")} required />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="quantity" label={t("form.quantity")} defaultValue="1" inputMode="decimal" required />
          <TextField name="unit" label={t("form.unit")} hint={t("rf.unitHint")} />
        </Grid>
        <TextField name="number" label={t("rf.partNumber")} hint={t("rf.optional")} />
        <SubmitButton label={t("rf.addPart")} />
      </VStack>
    </form>
  );
}

// Photographs of the visit, with when they were taken.
export function VisitPhotosForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const [files, setFiles] = useState<File[]>([]);
  return (
    <form
      action={(formData) => {
        for (const file of files) formData.append("photos", file);
        setFiles([]);
        formAction(formData);
      }}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <SelectField name="phase" label={t("rf.taken")} options={listOf("photoPhase", PHOTO_PHASES, locale)} defaultValue="before" required />
        <FileInput
          label={t("rf.photos")}
          description={t("rf.photosHint")}
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="image/jpeg,image/png,image/webp"
          isMultiple
          maxFiles={10}
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <SubmitButton label={t("rf.addPhotos")} />
      </VStack>
    </form>
  );
}

// Approves the report and plans another visit for what is left to do.
export function FollowUpForm({ action, today }: { action: FormAction; today: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name="reason" label={t("rf.followUpFor")} rows={2} hint={t("rf.followUpForHint")} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="followUpDate" label={t("rf.followUpDate")} min={today} required />
          <TextField name="followUpTime" label={t("rf.followUpTime")} hint={t("rf.timeHint")} />
        </Grid>
        <HStack>
          <SubmitButton label={t("rf.approveFollowUp")} />
        </HStack>
      </VStack>
    </form>
  );
}
