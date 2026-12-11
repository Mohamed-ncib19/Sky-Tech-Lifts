"use client";

import Form from "next/form";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, TextField, type Option } from "./fields";
import { FILTER_COLUMNS } from "./filter-bar";

const ANY = "all";

// Filters of the audit log: kind of record and person. Only two, so always in view.
export function AuditFilters({ values, kinds, people }: { values: { kind?: string; person?: string }; kinds: Option[]; people: Option[] }) {
  const { t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];

  return (
    <Form action="/admin/audit" aria-label={t("common.filters")}>
      <Grid columns={FILTER_COLUMNS} gap={3} align="end">
        <SelectField name="kind" label={t("audit.filter.kind")} options={withAny(kinds)} defaultValue={values.kind ?? ANY} />
        {people.length > 0 ? (
          <SelectField name="person" label={t("audit.filter.person")} options={withAny(people)} defaultValue={values.person ?? ANY} />
        ) : null}
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label={t("common.apply")} variant="secondary" />
          {filtered ? <Button label={t("common.clear")} href="/admin/audit" variant="ghost" /> : null}
        </HStack>
      </Grid>
    </Form>
  );
}

// The search box of the search page: the one thing on that page, so it is the primary action.
export function SearchBox({ q }: { q: string }) {
  const { t } = usePreferences();
  return (
    <Form action="/admin/search" aria-label={t("common.search")}>
      <VStack gap={2}>
        <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={3} align="end">
          <TextField name="q" label={t("common.search")} defaultValue={q} hint={t("search.hint")} autoFocus />
          <HStack>
            <Button type="submit" label={t("common.search")} variant="primary" />
          </HStack>
        </Grid>
      </VStack>
    </Form>
  );
}
