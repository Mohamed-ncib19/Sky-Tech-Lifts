"use client";

import Form from "next/form";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { DateField, SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 170, max: 6, repeat: "fit" } as const;

export type RequestFilterValues = { state?: string; customer?: string; building?: string; person?: string; from?: string; to?: string };

// Quick 1-click workflow chips and full filters for maintenance requests.
export function RequestFilters({
  values,
  customers,
  buildings,
  people,
}: {
  values: RequestFilterValues;
  customers: Option[];
  buildings: Option[];
  people: Option[];
}) {
  const { locale, t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];

  const states: Option[] = [
    { value: ANY, label: t("common.any") },
    { value: "pending", label: t("filter.reqPending") },
    { value: "approved", label: t("filter.reqApproved") },
    { value: "scheduled", label: t("filter.reqScheduled") },
    { value: "assigned", label: t("filter.reqAssigned") },
    { value: "completed", label: t("filter.reqCompleted") },
    { value: "rejected", label: statusLabelFallback(locale) },
  ];

  const chips: { label: string; href: string; active: boolean }[] = [
    { label: t("filter.all"), href: "/admin/maintenance", active: !values.state },
    { label: t("filter.reqPending"), href: "/admin/maintenance?state=pending", active: values.state === "pending" },
    { label: t("filter.reqApproved"), href: "/admin/maintenance?state=approved", active: values.state === "approved" },
    { label: t("filter.reqScheduled"), href: "/admin/maintenance?state=scheduled", active: values.state === "scheduled" },
    { label: t("filter.reqAssigned"), href: "/admin/maintenance?state=assigned", active: values.state === "assigned" },
    { label: t("filter.reqCompleted"), href: "/admin/maintenance?state=completed", active: values.state === "completed" },
  ];

  return (
    <VStack gap={3}>
      <HStack gap={2} wrap="wrap" vAlign="center">
        {chips.map((chip) => (
          <Button key={chip.href} label={chip.label} href={chip.href} variant={chip.active ? "primary" : "secondary"} size="sm" />
        ))}
      </HStack>
      <Form action="/admin/maintenance" aria-label={t("common.filters")}>
        <VStack gap={3}>
          <Grid columns={COLUMNS} gap={3}>
            <SelectField name="state" label={t("col.status")} options={states} defaultValue={values.state ?? ANY} />
            <SelectField name="customer" label={t("col.customer")} options={withAny(customers)} defaultValue={values.customer ?? ANY} />
            <SelectField name="building" label={t("col.buildings")} options={withAny(buildings)} defaultValue={values.building ?? ANY} />
            <SelectField
              name="person"
              label={locale === "fr" ? "Technicien" : "Carried out by"}
              options={withAny(people)}
              defaultValue={values.person ?? ANY}
            />
            <DateField name="from" label={locale === "fr" ? "Du" : "Sent from"} defaultValue={values.from} />
            <DateField name="to" label={locale === "fr" ? "Au" : "Sent until"} defaultValue={values.to} />
          </Grid>
          <HStack gap={2} wrap="wrap">
            <Button type="submit" label={locale === "fr" ? "Appliquer les filtres" : "Apply filters"} variant="primary" />
            {filtered ? <Button label={t("common.clearFilters")} href="/admin/maintenance" variant="secondary" /> : null}
          </HStack>
        </VStack>
      </Form>
    </VStack>
  );
}

function statusLabelFallback(locale: "en" | "fr") {
  return locale === "fr" ? "Refusée" : "Rejected";
}
