"use client";

import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Banner, Grid, Heading, Link, Text, VStack } from "./ds";
import {
  AreaField,
  CheckField,
  DateField,
  FormMessages,
  SelectField,
  SubmitButton,
  TextField,
  useResetKey,
  type Option,
} from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
// The whole form travels in one request; the server accepts 100 MB.
const MAX_TOTAL_BYTES = 90 * 1024 * 1024;
const megabytes = (bytes: number) => Math.round(bytes / (1024 * 1024));

export type FormCategory = { id: string; label: string; description: string | null; isRequired: boolean; perElevator: boolean };

type Slot = { key: string; label: string; hint: string };

// One upload field per category, or per category and elevator when the
// category asks for a photo of each elevator.
function slotsOf(categories: FormCategory[], elevators: { id: string; reference: string }[]): Slot[] {
  return categories.flatMap((category) => {
    const hint = [category.isRequired ? "Required." : "Optional.", category.description].filter(Boolean).join(" ");
    if (category.perElevator && elevators.length > 0) {
      return elevators.map((elevator) => ({
        key: `photo:${category.id}:${elevator.id}`,
        label: `${category.label}, ${elevator.reference}`,
        hint,
      }));
    }
    return [{ key: `photo:${category.id}:`, label: category.label, hint }];
  });
}

const asList = (value: File | File[] | null) => (Array.isArray(value) ? value : value ? [value] : []);

// The final completion report: date, description, observations, photos by
// category, optional documents and the explicit confirmation (CMP-03).
export function CompletionForm({
  action,
  categories,
  elevators,
  today,
  previous,
}: {
  action: FormAction;
  categories: FormCategory[];
  elevators: { id: string; reference: string }[];
  today: string;
  previous?: { submissionNo: number; photoCount: number; description: string; technicalObservations: string };
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [photos, setPhotos] = useState<Record<string, File[]>>({});
  const [documents, setDocuments] = useState<File[]>([]);
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const slots = slotsOf(categories, elevators);

  return (
    <form
      action={(formData) => {
        const all = [...Object.values(photos).flat(), ...documents];
        const total = all.reduce((sum, file) => sum + file.size, 0);
        if (total > MAX_TOTAL_BYTES) {
          setTooLarge(
            `These files weigh ${megabytes(total)} MB together; one submission carries up to ${megabytes(MAX_TOTAL_BYTES)} MB. Remove some photos or use smaller copies.`,
          );
          return;
        }
        setTooLarge(null);
        for (const [key, list] of Object.entries(photos)) for (const file of list) formData.append(key, file);
        for (const file of documents) formData.append("documents", file);
        formAction(formData);
      }}>
      <VStack gap={5}>
        <Grid columns={TWO_COLUMNS} gap={4}>
          <DateField name="completionDate" label="Completion date" defaultValue={today} />
        </Grid>
        <AreaField
          name="description"
          label="Completion description"
          rows={4}
          required
          defaultValue={previous?.description}
          hint="What was installed and delivered."
        />
        <AreaField
          name="technicalObservations"
          label="Technical observations"
          rows={3}
          required
          defaultValue={previous?.technicalObservations}
          hint="Tests carried out, measurements, remarks. Write “None” if there is nothing to report."
        />

        <VStack gap={3}>
          <Heading level={4} accessibilityLevel={3}>
            Photos
          </Heading>
          {previous && previous.photoCount > 0 ? (
            <CheckField
              name="keepPhotos"
              label={`Keep the ${previous.photoCount} photos of submission no. ${previous.submissionNo}`}
              hint="Untick to start again with new photos only."
              defaultChecked
            />
          ) : null}
          <Grid columns={TWO_COLUMNS} gap={4}>
            {slots.map((slot) => (
              <FileInput
                key={slot.key}
                label={slot.label}
                description={slot.hint}
                value={photos[slot.key] ?? []}
                onChange={(files) => setPhotos((current) => ({ ...current, [slot.key]: asList(files) }))}
                accept="image/jpeg,image/png,image/webp"
                isMultiple
                maxFiles={5}
                maxSize={MAX_FILE_BYTES}
                width="100%"
              />
            ))}
          </Grid>
        </VStack>

        <FileInput
          label="Supporting documents"
          description="Optional. Test reports or certificates, PDF or image, up to 5."
          value={documents}
          onChange={(files) => setDocuments(asList(files))}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          isMultiple
          maxFiles={5}
          maxSize={MAX_FILE_BYTES}
          width="100%"
        />

        <CheckField
          name="workConfirmed"
          label="I confirm that the required installation work is complete."
          hint="The report cannot be changed after it is sent. A correction is a new submission."
        />
        {tooLarge ? <Banner role="alert" status="error" title={tooLarge} /> : null}
        <FormMessages state={state} />
        <SubmitButton label="Submit final completion" />
      </VStack>
    </form>
  );
}

const RETURN_OPTIONS: Option[] = [
  { value: "more_photos_requested", label: "Request more photos" },
  { value: "corrections_requested", label: "Request corrections or more work" },
  { value: "rejected", label: "Reject" },
];

// Every decision other than approval: which one, and why (CMP-10).
export function ReturnCompletionForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <SelectField name="decision" label="Decision" options={RETURN_OPTIONS} placeholder="Choose what to ask for" />
        <AreaField name="reason" label="Reason" rows={2} hint="The chief reads this and corrects the submission." />
        <SubmitButton label="Return to the chief" variant="secondary" />
      </VStack>
    </form>
  );
}

// One photo of a submission: preview, name, and what it shows.
export function EvidencePhoto({ href, name, detail }: { href: string; name: string; detail: string }) {
  return (
    <VStack gap={1}>
      <Thumbnail src={href} alt={`${detail}: ${name}`} label={name} onClick={() => window.open(href, "_blank", "noopener")} />
      <Link href={href} isExternalLink>
        {name}
      </Link>
      <Text type="supporting" color="secondary">
        {detail}
      </Text>
    </VStack>
  );
}

// Settings of one evidence category, or a new one when `category` is absent.
export function CategoryForm({
  action,
  category,
}: {
  action: FormAction;
  category?: { label: string; description: string | null; isRequired: boolean; perElevator: boolean; isActive: boolean };
}) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction} aria-label={category ? `Category ${category.label}` : "New category"}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <VStack key={category ? "saved" : resetKey} gap={3}>
          <Grid columns={TWO_COLUMNS} gap={4}>
            <TextField name="label" label="Name" required defaultValue={category?.label} />
            <TextField
              name="description"
              label="What the photo must show"
              defaultValue={category?.description}
              hint="Optional. Shown to the chief under the upload field."
            />
          </Grid>
          <CheckField
            name="isRequired"
            label="Required"
            hint="A completion cannot be submitted without a photo in this category."
            defaultChecked={category?.isRequired}
          />
          <CheckField
            name="perElevator"
            label="One photo for each elevator"
            hint="Asks for a photo of every elevator of the project instead of one for the whole project."
            defaultChecked={category?.perElevator}
          />
          {category ? (
            <CheckField
              name="isActive"
              label="In use"
              hint="Untick to stop asking for it. Earlier submissions keep their photos."
              defaultChecked={category.isActive}
            />
          ) : null}
        </VStack>
        <SubmitButton label={category ? "Save category" : "Add category"} variant="secondary" />
      </VStack>
    </form>
  );
}

const ELEVATOR_STATUS_OPTIONS: Option[] = [
  { value: "planned", label: "Planned" },
  { value: "in_procurement", label: "In procurement" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "ready_for_delivery", label: "Ready for delivery" },
  { value: "installation_in_progress", label: "Installation in progress" },
  { value: "operational", label: "Operational" },
  { value: "under_maintenance", label: "Under maintenance" },
  { value: "out_of_service", label: "Out of service" },
];

// Where an elevator stands. With one elevator there is nothing to choose but the status.
export function ElevatorStatusForm({ action, elevators }: { action: FormAction; elevators: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <SelectField
            name="elevatorId"
            label="Elevator"
            options={elevators}
            defaultValue={elevators.length === 1 ? elevators[0].value : undefined}
            placeholder="Choose an elevator"
          />
          <SelectField name="status" label="New status" options={ELEVATOR_STATUS_OPTIONS} placeholder="Choose a status" />
        </Grid>
        <SubmitButton label="Save status" variant="secondary" />
      </VStack>
    </form>
  );
}
