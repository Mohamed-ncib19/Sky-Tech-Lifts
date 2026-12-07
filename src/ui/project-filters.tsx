"use client";

import Form from "next/form";
import { PROJECT_STATUS_KEYS } from "@/domain/project";
import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, TextField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 180, max: 4, repeat: "fit" } as const;

export type ProjectFilterValues = { q?: string; status?: string; customer?: string; person?: string };

// Search, quick 1-click status chips, and filters of the project list.
export function ProjectFilters({ values, customers, people }: { values: ProjectFilterValues; customers: Option[]; people: Option[] }) {
  const { locale, t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const anyLabel = t("common.any");
  const statuses: Option[] = [
    { value: ANY, label: anyLabel },
    ...PROJECT_STATUS_KEYS.map((value) => ({ value, label: statusLabel(value, locale) })),
  ];
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: anyLabel }, ...options];

  const chips: { label: string; href: string; active: boolean }[] = [
    { label: t("filter.all"), href: "/admin/projects", active: !values.status },
    { label: t("filter.active"), href: "/admin/projects?status=active", active: values.status === "active" },
    { label: t("filter.pendingApproval"), href: "/admin/projects?status=pending_final_approval", active: values.status === "pending_final_approval" },
    { label: t("filter.completed"), href: "/admin/projects?status=completed", active: values.status === "completed" },
  ];

  return (
    <VStack gap={3}>
      <HStack gap={2} wrap="wrap" vAlign="center">
        {chips.map((chip) => (
          <Button key={chip.href} label={chip.label} href={chip.href} variant={chip.active ? "primary" : "secondary"} size="sm" />
        ))}
      </HStack>
      <Form action="/admin/projects" aria-label={t("common.filters")}>
        <VStack gap={3}>
          <Grid columns={COLUMNS} gap={3}>
            <TextField
              name="q"
              label={t("common.search")}
              defaultValue={values.q}
              hint={locale === "fr" ? "Nom, référence ou client." : "Project name, reference or customer."}
            />
            <SelectField name="status" label={t("col.status")} options={statuses} defaultValue={values.status ?? ANY} />
            {customers.length > 1 ? <SelectField name="customer" label={t("col.customer")} options={withAny(customers)} defaultValue={values.customer ?? ANY} /> : null}
            {people.length > 0 ? (
              <SelectField
                name="person"
                label={locale === "fr" ? "Responsable ou chef" : "Manager or chief"}
                options={withAny(people)}
                defaultValue={values.person ?? ANY}
              />
            ) : null}
          </Grid>
          <HStack gap={2} wrap="wrap">
            <Button type="submit" label={t("common.apply")} variant="primary" />
            {filtered ? <Button label={t("common.clear")} href="/admin/projects" variant="secondary" /> : null}
          </HStack>
        </VStack>
      </Form>
    </VStack>
  );
}
