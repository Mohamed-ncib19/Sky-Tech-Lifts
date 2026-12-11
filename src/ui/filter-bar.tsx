"use client";

import Form from "next/form";
import type { ReactNode } from "react";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { usePreferences } from "@/i18n/client";
import { Button, Grid, HStack, Text, VStack } from "./ds";

// The filters of every list page (docs/REDESIGN_STRATEGY.md §5.2), one pattern:
//   1. quick views: the few slices people open most, one click each;
//   2. the detailed filters, folded under "More filters" until one is in use.
// Filters live in the address, so a filtered list can be shared and Back works.
// The quick view in use is a filled blue pill (the page mockups); the others are quiet.

export type QuickView = { label: string; href: string; active: boolean };

export function QuickViews({ label, views }: { label: string; views: QuickView[] }) {
  return (
    <HStack gap={1} wrap="wrap" vAlign="center" role="group" aria-label={label}>
      {views.map((view) => (
        <Button
          key={view.href}
          label={view.label}
          href={view.href}
          size="sm"
          variant={view.active ? "primary" : "ghost"}
          aria-current={view.active ? "page" : undefined}
        />
      ))}
    </HStack>
  );
}

export const FILTER_COLUMNS = { minWidth: 180, max: 4, repeat: "fit" } as const;

export function FilterForm({
  action,
  views,
  viewsLabel,
  // True when a detailed filter (not only a quick view) is in use: the form starts open.
  isRefined,
  // True when any filter or view is in use: "Clear" is offered.
  isFiltered,
  search,
  children,
}: {
  action: string;
  views?: QuickView[];
  viewsLabel?: string;
  isRefined: boolean;
  isFiltered: boolean;
  // A search field, always in view, first in the form.
  search?: ReactNode;
  // The detailed filters (selects, dates), folded until used.
  children?: ReactNode;
}) {
  const { t } = usePreferences();
  const buttons = (
    <HStack gap={2} wrap="wrap" vAlign="end">
      <Button type="submit" label={t("common.apply")} variant="secondary" />
      {isFiltered ? <Button label={t("common.clear")} href={action} variant="ghost" /> : null}
    </HStack>
  );
  const detailed = children ? (
    <Collapsible
      defaultIsOpen={isRefined}
      chevronPosition="start"
      trigger={
        <Text weight="medium" color="secondary">
          {t("ui.moreFilters")}
        </Text>
      }>
      <VStack gap={3} paddingBlockStart={2}>
        <Grid columns={FILTER_COLUMNS} gap={3}>
          {children}
        </Grid>
        {search ? null : buttons}
      </VStack>
    </Collapsible>
  ) : null;
  return (
    <VStack gap={3}>
      {views ? <QuickViews label={viewsLabel ?? t("common.filters")} views={views} /> : null}
      <Form action={action} aria-label={t("common.filters")}>
        <VStack gap={3}>
          {search ? (
            <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={3} align="end">
              {search}
              {buttons}
            </Grid>
          ) : null}
          {detailed}
          {search || children ? null : buttons}
        </VStack>
      </Form>
    </VStack>
  );
}
