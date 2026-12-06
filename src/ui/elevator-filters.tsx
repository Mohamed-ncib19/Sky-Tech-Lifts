"use client";

import Form from "next/form";
import { Button, Grid, HStack, VStack } from "./ds";
import { ELEVATOR_STATUS_OPTIONS } from "./elevator-statuses";
import { SelectField, type Option } from "./fields";

const ANY = "all";
const COLUMNS = { minWidth: 200, max: 3, repeat: "fit" } as const;
const withAny = (options: Option[]): Option[] => [{ value: ANY, label: "Any" }, ...options];

// Filters of the elevator list (P2-020). They live in the address.
export function ElevatorFilters({ values, buildings }: { values: { status?: string; building?: string }; buildings: Option[] }) {
  const filtered = Object.values(values).some(Boolean);
  return (
    <Form action="/admin/elevators" aria-label="Filters">
      <VStack gap={3}>
        <Grid columns={COLUMNS} gap={3}>
          <SelectField name="status" label="Status" options={withAny(ELEVATOR_STATUS_OPTIONS)} defaultValue={values.status ?? ANY} />
          <SelectField name="building" label="Building" options={withAny(buildings)} defaultValue={values.building ?? ANY} />
        </Grid>
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label="Apply" variant="primary" />
          {filtered ? <Button label="Clear" href="/admin/elevators" variant="secondary" /> : null}
        </HStack>
      </VStack>
    </Form>
  );
}
