"use client";

import { PROJECT_STATUS_KEYS } from "@/domain/project";
import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { SelectField, TextField, type Option } from "./fields";
import { FilterForm } from "./filter-bar";

const ANY = "all";

export type ProjectFilterValues = { q?: string; status?: string; customer?: string; person?: string };

// Search first, the status slices people open most, then customer and person.
export function ProjectFilters({ values, customers, people }: { values: ProjectFilterValues; customers: Option[]; people: Option[] }) {
  const { locale, t } = usePreferences();
  const any = { value: ANY, label: t("common.any") };
  const statuses: Option[] = [any, ...PROJECT_STATUS_KEYS.map((value) => ({ value, label: statusLabel(value, locale) }))];
  const withAny = (options: Option[]): Option[] => [any, ...options];
  const only = (status?: string) => (status ? `/admin/projects?status=${status}` : "/admin/projects");

  return (
    <FilterForm
      action="/admin/projects"
      viewsLabel={t("col.status")}
      views={[
        { label: t("filter.all"), href: only(), active: !values.status },
        { label: t("filter.active"), href: only("active"), active: values.status === "active" },
        { label: t("filter.pendingApproval"), href: only("pending_final_approval"), active: values.status === "pending_final_approval" },
        { label: t("filter.completed"), href: only("completed"), active: values.status === "completed" },
      ]}
      isRefined={Boolean(values.customer || values.person)}
      isFiltered={Object.values(values).some(Boolean)}
      search={<TextField name="q" label={t("common.search")} defaultValue={values.q} hint={t("project.filter.searchHint")} />}>
      <SelectField name="status" label={t("col.status")} options={statuses} defaultValue={values.status ?? ANY} />
      {customers.length > 1 ? <SelectField name="customer" label={t("col.customer")} options={withAny(customers)} defaultValue={values.customer ?? ANY} /> : null}
      {people.length > 0 ? (
        <SelectField name="person" label={t("project.filter.person")} options={withAny(people)} defaultValue={values.person ?? ANY} />
      ) : null}
    </FilterForm>
  );
}
