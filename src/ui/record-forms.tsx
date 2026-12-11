"use client";

import { useActionState, useState } from "react";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Icon } from "@astryxdesign/core/Icon";
import { ELEVATOR_TYPES } from "@/domain/elevator-types";
import { labelFor } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Button, Card, Grid, HStack, Text, VStack } from "./ds";
import { ICONS } from "./icons";
import { AreaField, CheckField, DateField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField, useResetKey } from "./fields";
import type { FormAction } from "./form-state";

const TWO_COLUMNS = { minWidth: 240, max: 2, repeat: "fit" } as const;
const THREE_COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;

export const CUSTOMER_TYPES: Record<string, string> = {
  hotel: "Hotel or resort",
  residential: "Residential building",
  commercial: "Commercial building",
  office: "Office building",
  other: "Other",
};
function useCustomerTypes() {
  const { locale } = usePreferences();
  return Object.keys(CUSTOMER_TYPES).map((value) => ({ value, label: labelFor("customerType", value, locale) }));
}

// The kinds of elevator, as options of a list, in the reader's language.
export function useElevatorTypes() {
  const { locale } = usePreferences();
  return ELEVATOR_TYPES.map((value) => ({ value, label: labelFor("elevType", value, locale) }));
}

type ElevatorLine = { id: number; type: string; serialNumber: string; manufacturer: string; model: string; unitPrice: string };
const blankElevator = (id: number): ElevatorLine => ({ id, type: "", serialNumber: "", manufacturer: "", model: "", unitPrice: "" });
const ELEVATORS_MAX = 50;

// The elevators of a new project, one card each: the type (required, the
// installation depends on it), the serial number when known, the maker, the
// model and the price before tax (what an invoice of the project starts
// from). Sent as "elevator.<n>.<field>".
function ElevatorLinesEditor({ currency }: { currency: string }) {
  const { t } = usePreferences();
  const types = useElevatorTypes();
  const [lines, setLines] = useState<ElevatorLine[]>([blankElevator(0)]);
  const [nextId, setNextId] = useState(1);
  const update = (id: number, field: keyof Omit<ElevatorLine, "id">) => (value: string) =>
    setLines((all) => all.map((line) => (line.id === id ? { ...line, [field]: value } : line)));
  const add = () => {
    // A new line starts with the type of the line above: a bank of identical lifts is common.
    setLines((all) => [
      ...all,
      { ...blankElevator(nextId), type: all.at(-1)?.type ?? "", manufacturer: all.at(-1)?.manufacturer ?? "", model: all.at(-1)?.model ?? "", unitPrice: all.at(-1)?.unitPrice ?? "" },
    ]);
    setNextId(nextId + 1);
  };
  const remove = (id: number) => setLines((all) => all.filter((line) => line.id !== id));
  return (
    <VStack gap={3} role="group" aria-label={t("rec.elevators")}>
      {lines.length === 0 ? (
        <Text type="supporting" color="secondary">
          {t("rec.noElevatorsYet")}
        </Text>
      ) : null}
      {lines.map((line, position) => {
        const n = position + 1;
        const name = (field: string) => `elevator.${position}.${field}`;
        return (
          <Card key={line.id} variant="muted" padding={4}>
            <VStack gap={3}>
              <HStack hAlign="between" vAlign="center">
                <Text weight="semibold">{t("rec.elevatorN", { n })}</Text>
                <Button
                  label={t("rec.removeElevatorLine", { n })}
                  tooltip={t("rec.removeElevatorLine", { n })}
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={ICONS.remove} />}
                  isIconOnly
                  onClick={() => remove(line.id)}
                />
              </HStack>
              <Grid columns={TWO_COLUMNS} gap={4}>
                <SelectField
                  name={name("type")}
                  label={t("elevator.type")}
                  options={types}
                  placeholder={t("elevator.typeChoose")}
                  value={line.type}
                  onChange={update(line.id, "type")}
                  required
                />
                <TextField name={name("serialNumber")} label={t("elevator.serial")} hint={t("elevator.serialHint")} value={line.serialNumber} onChange={update(line.id, "serialNumber")} />
                <TextField name={name("manufacturer")} label={t("elevator.manufacturer")} value={line.manufacturer} onChange={update(line.id, "manufacturer")} />
                <TextField name={name("model")} label={t("elevator.model")} value={line.model} onChange={update(line.id, "model")} />
                <TextField
                  name={name("unitPrice")}
                  label={t("elevator.price", { currency })}
                  hint={t("elevator.priceHint")}
                  inputMode="decimal"
                  placeholder="0.000"
                  value={line.unitPrice}
                  onChange={update(line.id, "unitPrice")}
                />
              </Grid>
            </VStack>
          </Card>
        );
      })}
      {lines.length < ELEVATORS_MAX ? (
        <HStack>
          <Button label={t("rec.addElevatorLine")} variant="secondary" size="sm" icon={<Icon icon={ICONS.add} />} onClick={add} />
        </HStack>
      ) : null}
    </VStack>
  );
}

export type CustomerValues = {
  name: string;
  customerType: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  taxId?: string | null;
  notes: string | null;
};

// A new customer, or the details of an existing one (pass `customer`).
// `cancelHref`: where Cancel goes back to, on a page of its own.
export function CustomerForm({ action, customer, cancelHref }: { action: FormAction; customer?: CustomerValues; cancelHref?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const types = useCustomerTypes();
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("fs.company")} description={t("fs.company.desc")}>
            <TextField name="name" label={t("rec.customerName")} defaultValue={customer?.name} required />
            <SelectField
              name="customerType"
              label={t("rec.type")}
              options={types}
              defaultValue={customer?.customerType ?? undefined}
              placeholder={t("rec.notSpecified")}
            />
            <TextField name="taxId" label={t("rec.taxId")} hint={t("rec.taxIdHint")} defaultValue={customer?.taxId} />
          </FormSection>
          <FormSection title={t("fs.contact")} description={t("fs.contact.desc")}>
            <FieldGrid>
              <TextField name="phone" label={t("form.phone")} type="tel" defaultValue={customer?.phone} />
              <TextField name="email" label={t("form.email")} type="email" defaultValue={customer?.email} />
              <TextField name="address" label={t("form.address")} defaultValue={customer?.address} />
              <TextField name="city" label={t("col.city")} defaultValue={customer?.city} />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("common.notes")} description={t("fs.notes.desc")}>
            <AreaField name="notes" label={t("common.notes")} defaultValue={customer?.notes} labelHidden />
          </FormSection>
        </FormSections>
        <FormActions cancelHref={cancelHref}>
          <SubmitButton label={customer ? t("rec.saveChanges") : t("rec.createCustomer")} />
        </FormActions>
      </VStack>
    </form>
  );
}

export type ContactValues = { fullName: string; position: string | null; phone: string | null; email: string | null; isPrimary: boolean };

// A person to call or write to at the customer. Not a portal account.
export function ContactForm({ action, contact }: { action: FormAction; contact?: ContactValues }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid columns={TWO_COLUMNS} gap={4}>
          <TextField name="fullName" label={t("rec.fullName")} defaultValue={contact?.fullName} required />
          <TextField name="position" label={t("rec.position")} defaultValue={contact?.position} hint={t("rec.positionHint")} />
          <TextField name="phone" label={t("form.phone")} type="tel" defaultValue={contact?.phone} />
          <TextField name="email" label={t("form.email")} type="email" defaultValue={contact?.email} />
        </Grid>
        <CheckField name="isPrimary" label={t("rec.mainContact")} defaultChecked={contact?.isPrimary} hint={t("rec.mainContactHint")} />
        <SubmitButton label={contact ? t("rec.saveChanges") : t("rec.addContact")} />
      </VStack>
    </form>
  );
}

export function BuildingForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={TWO_COLUMNS} gap={4}>
          <TextField name="name" label={t("rec.buildingName")} required />
          <TextField name="city" label={t("rec.buildingCity")} />
          <TextField name="address" label={t("rec.buildingAddress")} />
          <TextField name="contactName" label={t("rec.siteContact")} />
          <TextField name="contactPhone" label={t("rec.contactPhone")} type="tel" />
        </Grid>
        <SubmitButton label={t("rec.addBuilding")} variant="secondary" />
      </VStack>
    </form>
  );
}

export type CustomerOption = { id: string; name: string; buildings: { id: string; name: string }[] };
export type ChiefOption = { id: string; fullName: string; specialty: string | null };

// One form for the whole setup: the project, its customer and building (picked
// or created on the spot), and how many elevators it installs.
export function ProjectForm({
  action,
  customers,
  currency,
  initialCustomerId,
  canAddCustomer,
  cancelHref,
  chiefs,
}: {
  action: FormAction;
  customers: CustomerOption[];
  // The montage project chiefs; one of them leads the project from the start.
  chiefs: ChiefOption[];
  currency: string;
  initialCustomerId?: string;
  canAddCustomer: boolean;
  cancelHref?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { locale, t } = usePreferences();
  const types = useCustomerTypes();
  const hasCustomers = customers.length > 0;
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(hasCustomers ? "existing" : "new");
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const buildings = customers.find((c) => c.id === customerId)?.buildings ?? [];
  const [buildingChoice, setBuildingChoice] = useState<"existing" | "new">("existing");
  // A new customer has no building yet, and neither has a customer without one.
  const buildingMode = customerMode === "new" || (customerId !== "" && buildings.length === 0) ? "new" : buildingChoice;

  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />

        <FormSections>
        <FormSection title={t("rec.customerAndSite")} description={t("fs.site.desc")}>
          {hasCustomers && canAddCustomer ? (
            <RadioList
              label={t("col.customer")}
              isLabelHidden
              orientation="horizontal"
              value={customerMode}
              onChange={(value) => setCustomerMode(value === "new" ? "new" : "existing")}>
              <RadioListItem value="existing" label={t("rec.existingCustomer")} />
              <RadioListItem value="new" label={t("rec.newCustomer")} />
            </RadioList>
          ) : null}
          <input type="hidden" name="customerMode" value={customerMode} />
          <input type="hidden" name="buildingMode" value={buildingMode} />

          {customerMode === "existing" ? (
            <FieldGrid>
              <SelectField
                name="customerId"
                label={t("col.customer")}
                options={customers.map((c) => ({ value: c.id, label: c.name }))}
                value={customerId}
                onChange={setCustomerId}
                placeholder={t("rec.chooseCustomer")}
                required
              />
              {buildingMode === "existing" ? (
                <SelectField
                  key={customerId}
                  name="buildingId"
                  label={t("rec.building")}
                  options={buildings.map((b) => ({ value: b.id, label: b.name }))}
                  placeholder={customerId ? t("rec.chooseBuilding") : t("rec.chooseCustomerFirst")}
                  disabled={!customerId}
                  hint={t("rec.buildingHint")}
                  required
                />
              ) : (
                <TextField name="newBuildingName" label={t("rec.newBuildingName")} required hint={t("rec.buildingHint")} />
              )}
            </FieldGrid>
          ) : (
            <FieldGrid>
              <TextField name="newCustomerName" label={t("rec.customerName")} required />
              <SelectField name="newCustomerType" label={t("rec.customerType")} options={types} placeholder={t("rec.notSpecified")} />
              <TextField name="newCustomerCity" label={t("col.city")} />
              <TextField name="newBuildingName" label={t("rec.buildingName")} required hint={t("rec.buildingHint")} />
            </FieldGrid>
          )}

          {customerMode === "existing" && customerId && buildings.length > 0 && canAddCustomer ? (
            <RadioList
              label={t("rec.building")}
              isLabelHidden
              orientation="horizontal"
              value={buildingChoice}
              onChange={(value) => setBuildingChoice(value === "new" ? "new" : "existing")}>
              <RadioListItem value="existing" label={t("rec.existingBuilding")} />
              <RadioListItem value="new" label={t("rec.newBuilding")} />
            </RadioList>
          ) : null}
        </FormSection>

        <FormSection title={t("col.project")} description={t("fs.project.desc")}>
          <TextField name="name" label={t("rec.projectName")} required />
          <FieldGrid>
            <DateField name="startDate" label={t("project.startDate")} />
            <DateField name="expectedEndDate" label={t("rec.expectedEnd")} />
            <TextField
              name="contractValue"
              label={t("rec.contractValue", { currency })}
              inputMode="decimal"
              hint={t("rec.contractValueHint")}
            />
          </FieldGrid>
          <AreaField name="description" label={t("project.description")} />
        </FormSection>

        <FormSection title={t("rec.projectChief")} description={t("rec.projectChiefDesc")}>
          {chiefs.length > 0 ? (
            <SelectField
              name="chiefId"
              label={t("rec.projectChief")}
              options={chiefs.map((chief) => ({
                value: chief.id,
                label: chief.specialty ? `${chief.fullName} (${labelFor("specialty", chief.specialty, locale)})` : chief.fullName,
              }))}
              placeholder={t("rec.chooseChief")}
              required
            />
          ) : (
            <Text color="secondary">{t("rec.noChief")}</Text>
          )}
        </FormSection>

        <FormSection title={t("rec.elevators")} description={t("rec.elevatorsDesc")}>
          <ElevatorLinesEditor currency={currency} />
        </FormSection>
        </FormSections>

        <FormActions note={t("rec.savedTogether")} cancelHref={cancelHref}>
          <SubmitButton label={t("rec.createProject")} />
        </FormActions>
      </VStack>
    </form>
  );
}

// `currency` given: the price field is shown (only to people who see money).
export function ElevatorForm({ action, currency }: { action: FormAction; currency?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const elevatorTypes = useElevatorTypes();
  const resetKey = useResetKey(state);
  return (
    <form action={formAction}>
      <VStack gap={4}>
        <FormMessages state={state} />
        <Grid key={resetKey} columns={THREE_COLUMNS} gap={4}>
          <SelectField name="elevatorType" label={t("elevator.type")} options={elevatorTypes} placeholder={t("elevator.typeChoose")} required />
          <TextField name="manufacturer" label={t("elevator.manufacturer")} />
          <TextField name="model" label={t("elevator.model")} />
          <TextField name="serialNumber" label={t("elevator.serial")} hint={t("elevator.serialHint")} />
          <TextField name="capacityKg" label={t("elevator.capacityKg")} inputMode="numeric" />
          <TextField name="floorsServed" label={t("elevator.floorsServed")} inputMode="numeric" />
          {currency ? (
            <TextField name="unitPrice" label={t("elevator.price", { currency })} hint={t("elevator.priceHint")} inputMode="decimal" placeholder="0.000" />
          ) : null}
        </Grid>
        <SubmitButton label={t("rec.addElevator")} />
      </VStack>
    </form>
  );
}
