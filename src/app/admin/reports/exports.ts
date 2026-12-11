import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { listExpenses, listInvoices } from "@/modules/finance";
import { listStock } from "@/modules/inventory";
import { listElevators, listProjects } from "@/modules/projects";
import { listTasks } from "@/modules/tasks";
import type { AccessContext } from "@/server/policy/can";

// The exports (P7-002). Each one is the list its screen shows, read by the
// same function, so a file and its screen cannot disagree. A person without
// the right to a list does not get its export.

type Cell = string | number | boolean | Date | null | undefined;
export type Export = { title: string; description: string; rows: (ctx: AccessContext) => Promise<Record<string, Cell>[]> };

const day = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : "");

export const EXPORTS: Record<string, Export> = {
  projects: {
    title: "Projects",
    description: "Every project you may see, with its customer, status and dates.",
    rows: async (ctx) =>
      (await listProjects(ctx)).map((project) => ({
        Reference: project.reference,
        Project: project.name,
        Customer: project.customerName,
        Status: project.status,
        Chief: project.chiefName ?? "",
        "Expected end": day(project.expectedEndDate),
        Delayed: project.delayed ? "yes" : "no",
      })),
  },
  tasks: {
    title: "Tasks",
    description: "Every task you may see, with its project, person, state and deadline.",
    rows: async (ctx) =>
      (await listTasks(ctx)).map((task) => ({
        Reference: task.reference,
        Task: task.title,
        Project: task.projectName,
        "Assigned to": task.assigneeName ?? "",
        Status: task.status,
        Priority: task.priority,
        Due: day(task.dueDate),
        Overdue: task.overdue ? "yes" : "no",
        "Progress %": task.completionPct,
      })),
  },
  elevators: {
    title: "Elevators",
    description: "Every elevator you may see, with its building, project and status.",
    rows: async (ctx) =>
      (await listElevators(ctx)).map((elevator) => ({
        Reference: elevator.reference,
        Type: elevatorTypeLabel(elevator.elevatorType, "en") ?? "",
        "Serial number": elevator.serialNumber ?? "",
        Customer: elevator.customerName,
        Building: elevator.buildingName,
        Project: elevator.projectName ?? "",
        Status: elevator.status,
      })),
  },
  invoices: {
    title: "Invoices",
    description: "Customer invoices with what was paid and what is still owed.",
    rows: async (ctx) =>
      (await listInvoices(ctx)).map((invoice) => ({
        Reference: invoice.reference,
        Customer: invoice.customerName,
        Project: invoice.project?.name ?? "",
        Date: day(invoice.issueDate),
        Due: day(invoice.dueDate),
        Total: invoice.total,
        Paid: invoice.paid,
        Owed: invoice.owed,
        Currency: invoice.currency,
        State: invoice.state,
      })),
  },
  expenses: {
    title: "Expenses",
    description: "Supplier invoices and other costs, with the project they are charged to.",
    rows: async (ctx) =>
      (await listExpenses(ctx)).map((expense) => ({
        Date: day(expense.expenseDate),
        Description: expense.description,
        Category: expense.category,
        Supplier: expense.supplierName ?? "",
        "Invoice number": expense.documentNumber ?? "",
        Project: expense.project?.name ?? "",
        Amount: expense.amount,
        Currency: expense.currency,
        "Paid on": day(expense.paidOn),
      })),
  },
  stock: {
    title: "Stock",
    description: "Every item with its quantity on hand and its minimum.",
    rows: async (ctx) =>
      (await listStock(ctx)).map((item) => ({
        Code: item.sku,
        Item: item.name,
        Unit: item.unit,
        "On hand": item.onHand,
        Minimum: item.minQuantity,
        Low: item.low ? "yes" : "no",
        Supplier: item.supplierName ?? "",
      })),
  },
};

// Text a spreadsheet would run as a formula is written as plain text.
const cell = (value: Cell) => {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(rows: Record<string, Cell>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  return [headers.map(cell).join(","), ...rows.map((row) => headers.map((header) => cell(row[header])).join(","))].join("\r\n");
}
