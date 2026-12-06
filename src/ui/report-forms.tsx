"use client";

import { useActionState, useRef, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { PHOTO_PHASES, REPORT_OUTCOMES, type ReportOutcome } from "@/domain/maintenance-report";
import { Button, Grid, HStack, VStack } from "./ds";
import { AreaField, DateField, FormMessages, SelectField, SubmitButton, TextField, useResetKey, type Option } from "./fields";
import type { FormAction } from "./form-state";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const TWO_COLUMNS = { minWidth: 220, max: 2, repeat: "fit" } as const;
const OUTCOMES: Option[] = Object.entries(REPORT_OUTCOMES).map(([value, label]) => ({ value, label }));
const PHASES: Option[] = Object.entries(PHOTO_PHASES).map(([value, label]) => ({ value, label }));
const TIME = /^(\d{1,2}):(\d{2})$/;

// The report of a visit, written by the person who carries it out. "Save
// draft" keeps what is typed; "Send report" also hands it to the
// administration, after which it can no longer be changed.
export function ReportForm({
  action,
  report,
}: {
  action: FormAction;
  report: { workPerformed: string | null; technicalFindings: string | null; recommendations: string | null; outcome: ReportOutcome | null };
}) {
  const [state, formAction] = useActionState(action, undefined);
  const intent = useRef<"save" | "send">("send");
  return (
    <form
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
        <AreaField name="workPerformed" label="Work performed" defaultValue={report.workPerformed} rows={3} required />
        <AreaField name="technicalFindings" label="Technical findings" defaultValue={report.technicalFindings} rows={2} hint="For the office. Not shown to the client." />
        <AreaField name="recommendations" label="Recommendations" defaultValue={report.recommendations} rows={2} hint="Shown to the client." />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <SelectField name="outcome" label="Result of the visit" options={OUTCOMES} defaultValue={report.outcome ?? undefined} placeholder="Choose" required />
          <TextField name="endedTime" label="Work ended at" hint="For example 16:45. Leave empty if you have just finished." />
        </Grid>
        <FormMessages state={state} />
        <VStack gap={2}>
          <Button type="submit" label="Send report" variant="primary" size="lg" onClick={() => (intent.current = "send")} />
          <Button type="submit" label="Save draft" variant="secondary" onClick={() => (intent.current = "save")} />
        </VStack>
      </VStack>
    </form>
  );
}

// One part replaced or consumed.
export function PartForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4} key={resetKey}>
        <FormMessages state={state} />
        <TextField name="name" label="Part" required />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="quantity" label="Quantity" defaultValue="1" inputMode="decimal" required />
          <TextField name="unit" label="Unit" hint="Optional, for example piece or metre." />
        </Grid>
        <TextField name="number" label="Part number" hint="Optional." />
        <SubmitButton label="Add part" />
      </VStack>
    </form>
  );
}

// Photographs of the visit, with when they were taken.
export function VisitPhotosForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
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
        <SelectField name="phase" label="Taken" options={PHASES} defaultValue="before" required />
        <FileInput
          label="Photographs"
          description="Up to 10 at a time: JPEG, PNG or WebP."
          value={files}
          onChange={(next) => setFiles(Array.isArray(next) ? next : next ? [next] : [])}
          accept="image/jpeg,image/png,image/webp"
          isMultiple
          maxFiles={10}
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />
        <SubmitButton label="Add photographs" />
      </VStack>
    </form>
  );
}

// Approves the report and plans another visit for what is left to do.
export function FollowUpForm({ action, today }: { action: FormAction; today: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <AreaField name="reason" label="What the follow-up visit is for" rows={2} hint="Becomes the instructions of the new visit." />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="followUpDate" label="Follow-up date" min={today} required />
          <TextField name="followUpTime" label="Follow-up time" hint="Optional, for example 09:30." />
        </Grid>
        <HStack>
          <SubmitButton label="Approve and plan follow-up" />
        </HStack>
      </VStack>
    </form>
  );
}
