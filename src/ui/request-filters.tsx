"use client";

import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { DateField, SelectField, type Option } from "./fields";
import { FilterForm } from "./filter-bar";

const ANY = "all";

export type RequestFilterValues = { state?: string; customer?: string; building?: string; person?: string; from?: string; to?: string };

// The steps of the request workflow as quick views, then place, person and dates.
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
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];
  const states: Option[] = withAny([
    { value: "pending", label: t("filter.reqPending") },
    { value: "approved", label: t("filter.reqApproved") },
    { value: "scheduled", label: t("filter.reqScheduled") },
    { value: "assigned", label: t("filter.reqAssigned") },
    { value: "completed", label: t("filter.reqCompleted") },
    { value: "rejected", label: statusLabel("request.rejected", locale) },
  ]);
  const only = (state?: string) => (state ? `/admin/maintenance?state=${state}` : "/admin/maintenance");

  return (
    <FilterForm
      action="/admin/maintenance"
      viewsLabel={t("col.status")}
      views={[
        { label: t("filter.all"), href: only(), active: !values.state },
        { label: t("filter.reqPending"), href: only("pending"), active: values.state === "pending" },
        { label: t("filter.reqApproved"), href: only("approved"), active: values.state === "approved" },
        { label: t("filter.reqScheduled"), href: only("scheduled"), active: values.state === "scheduled" },
        { label: t("filter.reqAssigned"), href: only("assigned"), active: values.state === "assigned" },
        { label: t("filter.reqCompleted"), href: only("completed"), active: values.state === "completed" },
      ]}
      isRefined={Boolean(values.customer || values.building || values.person || values.from || values.to)}
      isFiltered={Object.values(values).some(Boolean)}>
      <SelectField name="state" label={t("col.status")} options={states} defaultValue={values.state ?? ANY} />
      <SelectField name="customer" label={t("col.customer")} options={withAny(customers)} defaultValue={values.customer ?? ANY} />
      <SelectField name="building" label={t("col.buildings")} options={withAny(buildings)} defaultValue={values.building ?? ANY} />
      <SelectField name="person" label={t("maint.filter.person")} options={withAny(people)} defaultValue={values.person ?? ANY} />
      <DateField name="from" label={t("maint.filter.from")} defaultValue={values.from} />
      <DateField name="to" label={t("maint.filter.to")} defaultValue={values.to} />
    </FilterForm>
  );
}
