"use client";

import type { ReactNode } from "react";
import { Table, proportional, type TableColumn } from "@astryxdesign/core/Table";

// `minWidth` is the narrowest a column may get, in the table's own unit; below
// the sum of them the table scrolls sideways instead of breaking words.
export type DataColumn = { key: string; header: string; align?: "start" | "end"; minWidth?: number; grow?: number };
export type DataRow = { id: string; cells: Record<string, ReactNode> };

// A table whose cells are prepared on the server. Each row carries its cells
// already rendered (text, links, status), keyed by column.
export function DataTable({
  label,
  columns,
  rows,
  density = "balanced",
}: {
  label: string;
  columns: DataColumn[];
  rows: DataRow[];
  density?: "compact" | "balanced" | "spacious";
}) {
  const tableColumns: TableColumn<DataRow>[] = columns.map((column) => ({
    key: column.key,
    header: column.header,
    align: column.align,
    width: proportional(column.grow ?? 1, { minWidth: column.minWidth ?? 120 }),
    renderCell: (row) => row.cells[column.key] ?? "—",
  }));
  return (
    <Table<DataRow>
      aria-label={label}
      data={rows}
      columns={tableColumns}
      idKey="id"
      density={density}
      dividers="rows"
      hasHover
    />
  );
}
