"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pagination } from "@astryxdesign/core/Pagination";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Section } from "@astryxdesign/core/Section";
import { Table, proportional, type TableColumn } from "@astryxdesign/core/Table";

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
        <Pagination label={`Pages of ${label}`} page={page} onChange={goTo} totalItems={rows.length} pageSize={pageSize} variant="pages" size="sm" />
      </HStack>
    </VStack>
  );
}

// The container of a table on a page (docs/DESIGN_SYSTEM.md §7.6): a Section
// with no padding, so the table's cells own the inset. Not a Card: records are
// rows on the page's surface, not boxes inside boxes.
export function TableRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Section padding={0} role="region" aria-label={label} className="tabular-nums">
      {children}
    </Section>
  );
}
