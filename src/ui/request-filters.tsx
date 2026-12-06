"use client";

import Form from "next/form";
import { REQUEST_LIST_STATES } from "@/domain/maintenance-request";
import { Button, Grid, HStack, VStack } from "./ds";
import { DateField, SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 180, max: 6, repeat: "fit" } as const;
const STATES: Option[] = [{ value: ANY, label: "Any" }, ...Object.entries(REQUEST_LIST_STATES).map(([value, label]) => ({ value, label }))];
const withAny = (options: Option[]): Option[] => [{ value: ANY, label: "Any" }, ...options];

export type RequestFilterValues = { state?: string; customer?: string; building?: string; person?: string; from?: string; to?: string };

// The filters of the maintenance list (MRQ-02). They live in the address, so
// a filtered list can be bookmarked or sent to a colleague.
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
  const filtered = Object.values(values).some(Boolean);
  return (
    <Form action="/admin/maintenance" aria-label="Filters">
      <VStack gap={3}>
        <Grid columns={COLUMNS} gap={3}>
          <SelectField name="state" label="Where it stands" options={STATES} defaultValue={values.state ?? ANY} />
          <SelectField name="customer" label="Client" options={withAny(customers)} defaultValue={values.customer ?? ANY} />
          <SelectField name="building" label="Building" options={withAny(buildings)} defaultValue={values.building ?? ANY} />
          <SelectField name="person" label="Carried out by" options={withAny(people)} defaultValue={values.person ?? ANY} />
          <DateField name="from" label="Sent from" defaultValue={values.from} />
          <DateField name="to" label="Sent until" defaultValue={values.to} />
        </Grid>
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label="Apply filters" variant="primary" />
          {filtered ? <Button label="Clear filters" href="/admin/maintenance" variant="secondary" /> : null}
        </HStack>
      </VStack>
    </Form>
  );
}
