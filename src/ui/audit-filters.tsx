"use client";

import Form from "next/form";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, VStack } from "./ds";
import { SelectField, TextField, type Option } from "./fields";

const ANY = "all";

// Filters of the audit log: kind of record and person. They live in the address.
export function AuditFilters({ values, kinds, people }: { values: { kind?: string; person?: string }; kinds: Option[]; people: Option[] }) {
  const { locale, t } = usePreferences();
  const filtered = Object.values(values).some(Boolean);
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];

  return (
    <Form action="/admin/audit" aria-label={t("common.filters")}>
      <VStack gap={3}>
        <Grid columns={{ minWidth: 200, max: 3, repeat: "fit" }} gap={3}>
          <SelectField
            name="kind"
            label={locale === "fr" ? "Type d'élément" : "Kind of record"}
            options={withAny(kinds)}
            defaultValue={values.kind ?? ANY}
          />
          {people.length > 0 ? (
            <SelectField
              name="person"
              label={locale === "fr" ? "Effectué par" : "Done by"}
              options={withAny(people)}
              defaultValue={values.person ?? ANY}
            />
          ) : null}
        </Grid>
        <HStack gap={2} wrap="wrap">
          <Button type="submit" label={t("common.apply")} variant="primary" />
          {filtered ? <Button label={t("common.clear")} href="/admin/audit" variant="secondary" /> : null}
        </HStack>
      </VStack>
    </Form>
  );
}

// The search box of the search page.
export function SearchBox({ q }: { q: string }) {
  const { locale, t } = usePreferences();
  return (
    <Form action="/admin/search" aria-label={t("common.search")}>
      <HStack gap={2} vAlign="end" wrap="wrap">
        <TextField
          name="q"
          label={t("common.search")}
          defaultValue={q}
          hint={
            locale === "fr"
              ? "Projet, tâche, ascenseur ou client : nom ou référence."
              : "A project, a task, an elevator or a customer: name or reference."
          }
          autoFocus
        />
        <Button type="submit" label={t("common.search")} variant="primary" />
      </HStack>
    </Form>
  );
}
