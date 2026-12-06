"use client";

import Form from "next/form";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;
const withAny = (options: Option[]): Option[] => [{ value: ANY, label: "Any" }, ...options];

// The views of the task list, in the words shown for them (TSK-12).
export const TASK_VIEW_OPTIONS: Option[] = [
  { value: "open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "upcoming", label: "Due in the next 7 days" },
  { value: "blocked", label: "Blocked" },
  { value: "pending_approval", label: "Waiting for approval" },
  { value: "completed", label: "Completed" },
];

export type TaskFilterValues = { view?: string; project?: string; person?: string };

// Filters of the task list (P2-015). They live in the address, so a narrowed
// list can be bookmarked or sent to a colleague.
export function TaskFilters({ values, projects, people }: { values: TaskFilterValues; projects: Option[]; people: Option[] }) {
  const filtered = Object.values(values).some(Boolean);
  return (
    <Form action="/admin/tasks" aria-label="Filters">
      <VStack gap={3}>
        <Grid columns={COLUMNS} gap={3}>
          <SelectField name="view" label="Show" options={withAny(TASK_VIEW_OPTIONS)} defaultValue={values.view ?? ANY} />
          {projects.length > 1 ? <SelectField name="project" label="Project" options={withAny(projects)} defaultValue={values.project ?? ANY} /> : null}
          {people.length > 0 ? <SelectField name="person" label="Assigned to" options={withAny(people)} defaultValue={values.person ?? ANY} /> : null}
        </Grid>
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label="Apply" variant="primary" />
          {filtered ? <Button label="Clear" href="/admin/tasks" variant="secondary" /> : null}
        </HStack>
      </VStack>
    </Form>
  );
}
