"use client";

import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { ELEVATOR_STATUS_OPTIONS } from "./elevator-statuses";
import { SelectField, type Option } from "./fields";
import { FilterForm } from "./filter-bar";

const ANY = "all";

// The states of the fleet people check most, then every status and the building.
export function ElevatorFilters({ values, buildings }: { values: { status?: string; building?: string }; buildings: Option[] }) {
  const { locale, t } = usePreferences();
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];
  const statuses: Option[] = ELEVATOR_STATUS_OPTIONS.map((option) => ({ value: option.value, label: statusLabel(option.value, locale) }));
  const only = (status?: string) => (status ? `/admin/elevators?status=${status}` : "/admin/elevators");

  return (
    <FilterForm
      action="/admin/elevators"
      viewsLabel={t("col.status")}
      views={[
        { label: t("filter.all"), href: only(), active: !values.status },
        { label: t("filter.operational"), href: only("operational"), active: values.status === "operational" },
        { label: t("filter.installing"), href: only("installation_in_progress"), active: values.status === "installation_in_progress" },
        { label: t("filter.underMaintenance"), href: only("under_maintenance"), active: values.status === "under_maintenance" },
        { label: t("filter.outOfService"), href: only("out_of_service"), active: values.status === "out_of_service" },
      ]}
      isRefined={Boolean(values.building)}
      isFiltered={Object.values(values).some(Boolean)}>
      <SelectField name="status" label={t("col.status")} options={withAny(statuses)} defaultValue={values.status ?? ANY} />
      <SelectField name="building" label={t("col.buildings")} options={withAny(buildings)} defaultValue={values.building ?? ANY} />
    </FilterForm>
  );
}
