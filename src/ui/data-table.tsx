"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pagination } from "@astryxdesign/core/Pagination";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";
import { Table, proportional, type TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { usePreferences } from "@/i18n/client";

// `minWidth` is the narrowest a column may get, in the table's own unit; below
// the sum of them the table scrolls sideways instead of breaking words.
export type DataColumn = { key: string; header: string; align?: "start" | "end"; minWidth?: number; grow?: number };
export type DataRow = { id: string; cells: Record<string, ReactNode> };

// A table whose cells are prepared on the server. Each row carries its cells
// already rendered (text, links, status), keyed by column.
// Past `pageSize` rows the table shows page numbers under it; the page is in
// the address (`?page=2`), so a page can be shared and the back button works.
export function DataTable({
  label,
  columns,
  rows,
  density = "balanced",
  pageSize = 25,
}: {
  label: string;
  columns: DataColumn[];
  rows: DataRow[];
  density?: "compact" | "balanced" | "spacious";
  pageSize?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { t } = usePreferences();
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number(params.get("page")) || 1));
  const shown = pages > 1 ? rows.slice((page - 1) * pageSize, page * pageSize) : rows;
  const goTo = (next: number) => {
    const query = new URLSearchParams(params.toString());
    if (next > 1) query.set("page", String(next));
    else query.delete("page");
    const search = query.toString();
    router.push(search ? `${pathname}?${search}` : pathname);
  };
  const tableColumns: TableColumn<DataRow>[] = columns.map((column) => ({
    key: column.key,
    header: column.header,
    align: column.align,
    width: proportional(column.grow ?? 1, { minWidth: column.minWidth ?? 120 }),
    renderCell: (row) => row.cells[column.key] ?? "—",
  }));
  const table = (
    <Table<DataRow>
      aria-label={label}
      data={shown}
      columns={tableColumns}
      idKey="id"
      density={density}
      dividers="rows"
      hasHover
    />
  );
  if (pages === 1) return table;
  return (
    <VStack gap={0}>
      {table}
      <HStack hAlign="end" padding={3}>
        <Pagination label={t("ui.pagesOf", { label })} page={page} onChange={goTo} totalItems={rows.length} pageSize={pageSize} variant="pages" size="sm" />
      </HStack>
    </VStack>
  );
}

// The frame of a list page (docs/REDESIGN_STRATEGY.md §5.2): one region that
// holds, in order, the filters of the list, how many rows they let through,
// then the rows. The table runs to the frame's edges; its cells own the inset.
// The same flat frame as a Panel, so every region of every page looks alike.
export function TableRegion({
  label,
  toolbar,
  count,
  children,
}: {
  label: string;
  // Search and filters of the list, drawn above the rows.
  toolbar?: ReactNode;
  // How many rows the list holds now; shown under the filters.
  count?: number;
  children: ReactNode;
}) {
  const { t } = usePreferences();
  const head = toolbar || count !== undefined;
  return (
    <Card padding={0} role="region" aria-label={label} className="tabular-nums">
      {head ? (
        <VStack gap={3} padding={4}>
          {toolbar}
          {count !== undefined ? (
            <Text type="supporting" color="secondary" aria-live="polite">
              {t(count === 1 ? "ui.resultOne" : "ui.results", { count })}
            </Text>
          ) : null}
        </VStack>
      ) : null}
      {head ? <Divider /> : null}
      {children}
    </Card>
  );
}
