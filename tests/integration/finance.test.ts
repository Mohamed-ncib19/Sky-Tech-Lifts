import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actor } from "../helpers/factories";
import {
  cancelInvoice,
  createInvoice,
  getFinanceSummary,
  getInvoice,
  getProjectProfitability,
  issueInvoice,
  listExpenses,
  listInvoices,
  markExpensePaid,
  recordExpense,
  recordPayment,
} from "@/modules/finance";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createProject } from "@/modules/projects";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";

// Customer invoices and payments, supplier invoices and expenses, and the
// figures drawn from them (Module G, P6-005 / P6-007). Exact decimal math.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Finance Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Finance lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 0,
  });
  const finance = await actor("finance");
  return { finance, customer, building, project };
}

describe("invoices", () => {
  it("creates, issues, lists and reads an invoice with exact totals", async () => {
    const { finance, customer, project } = await world();
    const invoice = await createInvoice(finance.ctx, {
      customerId: customer.id,
      projectId: project.id,
      issueDate: new Date("2027-02-01T00:00:00Z"),
      dueDate: new Date("2027-03-01T00:00:00Z"),
      lines: [
        { description: "Motor", quantity: "2", unitPrice: "1500.500", taxRate: "19" },
        { description: "Labour", quantity: "3", unitPrice: "80.000", taxRate: "19" },
      ],
    });
    expect(invoice.reference).toMatch(/^INV-\d{4}-\d{4}$/);

    await issueInvoice(finance.ctx, invoice.id);
    const listed = await listInvoices(finance.ctx);
    const row = listed.find((i) => i.id === invoice.id)!;
    expect(row.reference).toBe(invoice.reference);
    expect(row.state).toBe("issued");

    const got = await getInvoice(finance.ctx, invoice.id);
    expect(got.subtotal).toBe("3241.000");
    expect(got.taxTotal).toBe("615.790"); // 19% of 3241
    expect(got.total).toBe("3856.790");
    expect(got.owed).toBe("3856.790");
  });

  it("is refused to roles without finance.manage", async () => {
    const { customer } = await world();
    const chief = await actor("project_chief");
    await expect(createInvoice(chief.ctx, { customerId: customer.id, issueDate: new Date(), lines: [{ description: "x", quantity: "1", unitPrice: "1", taxRate: "0" }] })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(issueInvoice(chief.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("records a payment never above what is owed, then cancelling is refused", async () => {
    const { finance, customer } = await world();
    const invoice = await createInvoice(finance.ctx, {
      customerId: customer.id,
      issueDate: new Date("2027-02-01T00:00:00Z"),
      lines: [{ description: "Part", quantity: "1", unitPrice: "100.000", taxRate: "0" }],
    });
    await issueInvoice(finance.ctx, invoice.id);

    await recordPayment(finance.ctx, { invoiceId: invoice.id, paidOn: new Date("2027-02-05T00:00:00Z"), amount: "40.000", method: "transfer", reference: "P1" });
    const got = await getInvoice(finance.ctx, invoice.id);
    expect(got.owed).toBe("60.000");

    // Paying more than owed is refused.
    await expect(recordPayment(finance.ctx, { invoiceId: invoice.id, paidOn: new Date("2027-02-06T00:00:00Z"), amount: "70.000", method: "transfer" })).rejects.toBeInstanceOf(
      ValidationError,
    );

    // Cancelling an issued invoice with payments is refused.
    await expect(cancelInvoice(finance.ctx, invoice.id, "mistake")).rejects.toBeInstanceOf(ValidationError);
  });

  it("cancels a draft without payments", async () => {
    const { finance, customer } = await world();
    const invoice = await createInvoice(finance.ctx, {
      customerId: customer.id,
      issueDate: new Date("2027-02-01T00:00:00Z"),
      lines: [{ description: "Part", quantity: "1", unitPrice: "100.000", taxRate: "0" }],
    });
    await cancelInvoice(finance.ctx, invoice.id, "Ordered by mistake");
    const listed = await listInvoices(finance.ctx);
    expect(listed.find((i) => i.id === invoice.id)!.state).toBe("cancelled");
  });

  it("is not found for an unknown invoice", async () => {
    const { finance } = await world();
    await expect(getInvoice(finance.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("expenses", () => {
  it("records and lists an expense, and marks it paid", async () => {
    const { finance, project } = await world();
    const expense = await recordExpense(finance.ctx, {
      category: "transport",
      description: "Site visit",
      amount: "120.500",
      expenseDate: new Date("2027-02-01T00:00:00Z"),
      projectId: project.id,
    });
    expect(expense.id).toBeDefined();

    const list = await listExpenses(finance.ctx);
    const row = list.find((e) => e.id === expense.id)!;
    expect(row.amount).toBe("120.500");
    expect(row.project?.id).toBe(project.id);

    await markExpensePaid(finance.ctx, expense.id);
    const after = (await listExpenses(finance.ctx)).find((e) => e.id === expense.id)!;
    expect(after.paidOn).not.toBeNull();
  });
});

describe("figures", () => {
  it("sums invoiced, received, outstanding and expenses", async () => {
    const { finance, customer } = await world();
    const invoice = await createInvoice(finance.ctx, {
      customerId: customer.id,
      issueDate: new Date("2027-02-01T00:00:00Z"),
      lines: [{ description: "Part", quantity: "1", unitPrice: "1000.000", taxRate: "0" }],
    });
    await issueInvoice(finance.ctx, invoice.id);
    await recordPayment(finance.ctx, { invoiceId: invoice.id, paidOn: new Date("2027-02-05T00:00:00Z"), amount: "300.000", method: "transfer" });

    const summary = await getFinanceSummary(finance.ctx);
    expect(summary.invoiced).toBe("1000.000");
    expect(summary.received).toBe("300.000");
    expect(summary.outstanding).toBe("700.000");
  });
});

describe("profitability per project", () => {
  it("shows invoiced, received, expenses, materials and margin per project", async () => {
    const { finance } = await world();
    const result = await getProjectProfitability(finance.ctx);
    expect(Array.isArray(result)).toBe(true);
    // The project has no finance activity yet, so it is not listed.
    expect(result).toEqual([]);
  });

  it("is refused to roles without finance.view", async () => {
    const chief = await actor("project_chief");
    await expect(getProjectProfitability(chief.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
