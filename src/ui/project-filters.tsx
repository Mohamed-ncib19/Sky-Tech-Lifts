"use client";

import Form from "next/form";
import { PROJECT_STATUSES } from "@/domain/project";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, TextField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 180, max: 4, repeat: "fit" } as const;
const STATUSES: Option[] = [{ value: ANY, label: "Any" }, ...Object.entries(PROJECT_STATUSES).map(([value, label]) => ({ value, label }))];
const withAny = (options: Option[]): Option[] => [{ value: ANY, label: "Any" }, ...options];

export type ProjectFilterValues = { q?: string; status?: string; customer?: string; person?: string };

// Search and filters of the project list (P2-006). They live in the address,
// so a narrowed list can be bookmarked or sent to a colleague.
export function ProjectFilters({ values, customers, people }: { values: ProjectFilterValues; customers: Option[]; people: Option[] }) {
  const filtered = Object.values(values).some(Boolean);
  return (
    <Form action="/admin/projects" aria-label="Search and filters">
      <VStack gap={3}>
        <Grid columns={COLUMNS} gap={3}>
          <TextField name="q" label="Search" defaultValue={values.q} hint="Project name, reference or customer." />
          <SelectField name="status" label="Status" options={STATUSES} defaultValue={values.status ?? ANY} />
          {customers.length > 1 ? <SelectField name="customer" label="Customer" options={withAny(customers)} defaultValue={values.customer ?? ANY} /> : null}
          {people.length > 0 ? <SelectField name="person" label="Manager or chief" options={withAny(people)} defaultValue={values.person ?? ANY} /> : null}
        </Grid>
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label="Apply" variant="primary" />
          {filtered ? <Button label="Clear" href="/admin/projects" variant="secondary" /> : null}
        </HStack>
      </VStack>
    </Form>
  );
}
