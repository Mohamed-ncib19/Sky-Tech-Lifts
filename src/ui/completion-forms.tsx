"use client";

import { ELEVATOR_STATUS_OPTIONS } from "./elevator-statuses";
import { useActionState, useState } from "react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Lightbox } from "@astryxdesign/core/Lightbox";
import { statusLabel, type TranslationKey } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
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
function slotsOf(categories: FormCategory[], elevators: { id: string; reference: string }[], t: (key: TranslationKey) => string): Slot[] {
  return categories.flatMap((category) => {
    const hint = [category.isRequired ? t("cmp.required") : t("cmp.optional"), category.description].filter(Boolean).join(" ");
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
  const { t } = usePreferences();
  const [photos, setPhotos] = useState<Record<string, File[]>>({});
  const [documents, setDocuments] = useState<File[]>([]);
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const slots = slotsOf(categories, elevators, t);

  return (
    <form
      action={(formData) => {
        const all = [...Object.values(photos).flat(), ...documents];
        const total = all.reduce((sum, file) => sum + file.size, 0);
        if (total > MAX_TOTAL_BYTES) {
          setTooLarge(
            t("cmp.tooLarge", { total: megabytes(total), max: megabytes(MAX_TOTAL_BYTES) }),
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
          <DateField name="completionDate" label={t("cmp.date")} defaultValue={today} />
        </Grid>
        <AreaField
          name="description"
          label={t("cmp.description")}
          rows={4}
          required
          defaultValue={previous?.description}
          hint={t("cmp.descriptionHint")}
        />
        <AreaField
          name="technicalObservations"
          label={t("cmp.observations")}
          rows={3}
          required
          defaultValue={previous?.technicalObservations}
          hint={t("cmp.observationsHint")}
        />

        <VStack gap={3}>
          <Heading level={4} accessibilityLevel={3}>
            {t("cmp.photos")}
          </Heading>
          {previous && previous.photoCount > 0 ? (
            <CheckField
              name="keepPhotos"
              label={t("cmp.keepPhotos", { count: previous.photoCount, n: previous.submissionNo })}
              hint={t("cmp.keepPhotosHint")}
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
          label={t("cmp.documents")}
          description={t("cmp.documentsHint")}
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
          label={t("cmp.confirm")}
          hint={t("cmp.confirmHint")}
        />
        {tooLarge ? <Banner role="alert" status="error" title={tooLarge} /> : null}
        <FormMessages state={state} />
        <SubmitButton label={t("cmp.submit")} />
      </VStack>
    </form>
  );
}

const RETURN_OPTIONS = ["more_photos_requested", "corrections_requested", "rejected"] as const;

// Every decision other than approval: which one, and why (CMP-10).
export function ReturnCompletionForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <SelectField name="decision" label={t("cmp.decision")} options={RETURN_OPTIONS.map((value) => ({ value, label: t(`cmp.return.${value}`) }))} placeholder={t("cmp.decisionPlaceholder")} />
        <AreaField name="reason" label={t("form.reason")} rows={2} hint={t("cmp.reasonHint")} />
        <SubmitButton label={t("cmp.returnButton")} />
      </VStack>
    </form>
  );
}

// One photo of a submission: preview, name, and what it shows.
export function EvidencePhoto({ href, name, detail }: { href: string; name: string; detail: string }) {
  const [isViewing, setViewing] = useState(false);
  return (
    <VStack gap={1}>
      {/* The gallery shows the small copy; a click opens the photo as it was
          taken, over the page, with zoom (docs/DESIGN_SYSTEM.md §7.13). */}
      <Thumbnail src={`${href}?size=small`} alt={`${detail}: ${name}`} label={name} onClick={() => setViewing(true)} />
      <Lightbox isOpen={isViewing} onOpenChange={setViewing} media={{ src: href, alt: `${detail}: ${name}`, caption: `${name}, ${detail}` }} hasZoom />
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
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction} aria-label={category ? t("cmp.categoryNamed", { label: category.label }) : t("cmp.newCategory")}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <VStack key={category ? "saved" : resetKey} gap={3}>
          <Grid columns={TWO_COLUMNS} gap={4}>
            <TextField name="label" label={t("col.name")} required defaultValue={category?.label} />
            <TextField
              name="description"
              label={t("cmp.mustShow")}
              defaultValue={category?.description}
              hint={t("cmp.mustShowHint")}
            />
          </Grid>
          <CheckField
            name="isRequired"
            label={t("cmp.requiredLabel")}
            hint={t("cmp.requiredHint")}
            defaultChecked={category?.isRequired}
          />
          <CheckField
            name="perElevator"
            label={t("cmp.perElevator")}
            hint={t("cmp.perElevatorHint")}
            defaultChecked={category?.perElevator}
          />
          {category ? (
            <CheckField
              name="isActive"
              label={t("cmp.inUse")}
              hint={t("cmp.inUseHint")}
              defaultChecked={category.isActive}
            />
          ) : null}
        </VStack>
        <SubmitButton label={category ? t("cmp.saveCategory") : t("cmp.addCategory")} />
      </VStack>
    </form>
  );
}

// Where an elevator stands. With one elevator there is nothing to choose but the status.
export function ElevatorStatusForm({ action, elevators }: { action: FormAction; elevators: Option[] }) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={3}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <SelectField
            name="elevatorId"
            label={t("col.elevator")}
            options={elevators}
            defaultValue={elevators.length === 1 ? elevators[0].value : undefined}
            placeholder={t("cmp.chooseElevator")}
          />
          <SelectField name="status" label={t("cmp.newStatus")} options={ELEVATOR_STATUS_OPTIONS.map((option) => ({ value: option.value, label: statusLabel(option.value, locale) }))} placeholder={t("cmp.chooseStatus")} />
        </Grid>
        <SubmitButton label={t("cmp.saveStatus")} />
      </VStack>
    </form>
  );
}
