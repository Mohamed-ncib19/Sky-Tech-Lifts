"use client";

import { usePreferences } from "@/i18n/client";
import { SelectField, type Option } from "./fields";
import { FilterForm } from "./filter-bar";

const ANY = "all";

export type TaskFilterValues = { view?: string; project?: string; person?: string };

// The task slices people open most, then project and person.
export function TaskFilters({ values, projects, people }: { values: TaskFilterValues; projects: Option[]; people: Option[] }) {
  const { t } = usePreferences();
  const viewOptions: Option[] = [
    { value: "open", label: t("filter.open") },
    { value: "overdue", label: t("filter.overdue") },
    { value: "upcoming", label: t("filter.upcoming") },
    { value: "blocked", label: t("filter.blocked") },
    { value: "pending_approval", label: t("filter.waitingApproval") },
    { value: "completed", label: t("filter.completed") },
  ];
  const withAny = (options: Option[]): Option[] => [{ value: ANY, label: t("common.any") }, ...options];
  const only = (view?: string) => (view ? `/admin/tasks?view=${view}` : "/admin/tasks");

  return (
    <FilterForm
      action="/admin/tasks"
      viewsLabel={t("task.filter.show")}
      views={[
        { label: t("filter.all"), href: only(), active: !values.view },
        { label: t("filter.open"), href: only("open"), active: values.view === "open" },
        { label: t("filter.overdue"), href: only("overdue"), active: values.view === "overdue" },
        { label: t("filter.waitingApproval"), href: only("pending_approval"), active: values.view === "pending_approval" },
        { label: t("filter.blocked"), href: only("blocked"), active: values.view === "blocked" },
        { label: t("filter.completed"), href: only("completed"), active: values.view === "completed" },
      ]}
      isRefined={Boolean(values.project || values.person)}
      isFiltered={Object.values(values).some(Boolean)}>
      <SelectField name="view" label={t("task.filter.show")} options={withAny(viewOptions)} defaultValue={values.view ?? ANY} />
      {projects.length > 1 ? <SelectField name="project" label={t("col.project")} options={withAny(projects)} defaultValue={values.project ?? ANY} /> : null}
      {people.length > 0 ? (
        <SelectField name="person" label={t("task.filter.assignedTo")} options={withAny(people)} defaultValue={values.person ?? ANY} />
      ) : null}
    </FilterForm>
  );
}
