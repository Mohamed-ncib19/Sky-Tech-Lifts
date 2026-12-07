"use client";

import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { usePreferences } from "@/i18n/client";

// Share of a project's tasks that are completed, as a bar with its count.
export function TaskProgress({ label, completed, total }: { label: string; completed: number; total: number }) {
  const { t } = usePreferences();
  if (total === 0) {
    return (
      <Text type="supporting" color="secondary">
        {t("task.noTasks")}
      </Text>
    );
  }
  return (
    <ProgressBar
      label={label}
      isLabelHidden
      value={completed}
      max={total}
      hasValueLabel
      formatValueLabel={() => t("task.doneOf", { completed, total })}
      variant={completed === total ? "success" : "accent"}
    />
  );
}

// How far one task is, from 0 to 100.
export function PercentBar({ label, value }: { label: string; value: number }) {
  return <ProgressBar label={label} isLabelHidden value={value} max={100} hasValueLabel variant={value >= 100 ? "success" : "accent"} />;
}
