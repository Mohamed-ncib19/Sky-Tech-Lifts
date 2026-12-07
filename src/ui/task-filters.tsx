"use client";

import Form from "next/form";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;

export type TaskFilterValues = { view?: string; project?: string; person?: string };

// Quick 1-click view chips and filters of the task list.
export function TaskFilters({ values, projects, people }: { values: TaskFilterValues; projects: Option[]; people: Option[] }) {
  const { locale, t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const viewOptions: Option[] = [
    { value: "open", label: t("filter.open") },
    { value: "overdue", label: t("filter.overdue") },
    { value: "upcoming", label: t("filter.upcoming") },
    { value: "blocked", label: t("filter.blocked") },
    { value: "pending_approval", label: t("filter.waitingApproval") },
    { value: "completed", label: t("filter.completed") },
  ];
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];

  const chips: { label: string; href: string; active: boolean }[] = [
    { label: t("filter.all"), href: "/admin/tasks", active: !values.view },
    { label: t("filter.open"), href: "/admin/tasks?view=open", active: values.view === "open" },
    { label: t("filter.overdue"), href: "/admin/tasks?view=overdue", active: values.view === "overdue" },
    { label: t("filter.waitingApproval"), href: "/admin/tasks?view=pending_approval", active: values.view === "pending_approval" },
    { label: t("filter.blocked"), href: "/admin/tasks?view=blocked", active: values.view === "blocked" },
    { label: t("filter.completed"), href: "/admin/tasks?view=completed", active: values.view === "completed" },
  ];

  return (
    <VStack gap={3}>
      <HStack gap={2} wrap="wrap" vAlign="center">
        {chips.map((chip) => (
          <Button key={chip.href} label={chip.label} href={chip.href} variant={chip.active ? "primary" : "secondary"} size="sm" />
        ))}
      </HStack>
      <Form action="/admin/tasks" aria-label={t("common.filters")}>
        <VStack gap={3}>
          <Grid columns={COLUMNS} gap={3}>
            <SelectField name="view" label={locale === "fr" ? "Afficher" : "Show"} options={withAny(viewOptions)} defaultValue={values.view ?? ANY} />
            {projects.length > 1 ? <SelectField name="project" label={t("col.project")} options={withAny(projects)} defaultValue={values.project ?? ANY} /> : null}
            {people.length > 0 ? (
              <SelectField
                name="person"
                label={locale === "fr" ? "Assignée à" : "Assigned to"}
                options={withAny(people)}
                defaultValue={values.person ?? ANY}
              />
            ) : null}
          </Grid>
          <HStack gap={2} wrap="wrap">
            <Button type="submit" label={t("common.apply")} variant="primary" />
            {filtered ? <Button label={t("common.clear")} href="/admin/tasks" variant="secondary" /> : null}
          </HStack>
        </VStack>
      </Form>
    </VStack>
  );
}
