"use client";

import Form from "next/form";
import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { ELEVATOR_STATUS_OPTIONS } from "./elevator-statuses";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;

// Quick 1-click status chips and filters for the elevator fleet.
export function ElevatorFilters({ values, buildings }: { values: { status?: string; building?: string }; buildings: Option[] }) {
  const { locale, t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];
  const localizedStatuses: Option[] = ELEVATOR_STATUS_OPTIONS.map((opt) => ({
    value: opt.value,
    label: statusLabel(opt.value, locale),
  }));

  const chips: { label: string; href: string; active: boolean }[] = [
    { label: t("filter.all"), href: "/admin/elevators", active: !values.status },
    { label: t("filter.operational"), href: "/admin/elevators?status=operational", active: values.status === "operational" },
    { label: t("filter.installing"), href: "/admin/elevators?status=installation_in_progress", active: values.status === "installation_in_progress" },
    { label: t("filter.underMaintenance"), href: "/admin/elevators?status=under_maintenance", active: values.status === "under_maintenance" },
    { label: t("filter.outOfService"), href: "/admin/elevators?status=out_of_service", active: values.status === "out_of_service" },
  ];

  return (
    <VStack gap={3}>
      <HStack gap={2} wrap="wrap" vAlign="center">
        {chips.map((chip) => (
          <Button key={chip.href} label={chip.label} href={chip.href} variant={chip.active ? "primary" : "secondary"} size="sm" />
        ))}
      </HStack>
      <Form action="/admin/elevators" aria-label={t("common.filters")}>
        <VStack gap={3}>
          <Grid columns={COLUMNS} gap={3}>
            <SelectField name="status" label={t("col.status")} options={withAny(localizedStatuses)} defaultValue={values.status ?? ANY} />
            <SelectField name="building" label={t("col.buildings")} options={withAny(buildings)} defaultValue={values.building ?? ANY} />
          </Grid>
          <HStack gap={2} wrap="wrap">
            <Button type="submit" label={t("common.apply")} variant="primary" />
            {filtered ? <Button label={t("common.clear")} href="/admin/elevators" variant="secondary" /> : null}
          </HStack>
        </VStack>
      </Form>
    </VStack>
  );
}
