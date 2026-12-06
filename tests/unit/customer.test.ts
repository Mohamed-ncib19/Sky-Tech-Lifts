import { describe, expect, it } from "vitest";
import { checkCustomerArchive } from "@/domain/customer";

// When a customer may be archived: only when nothing of theirs is still open.
describe("archiving a customer", () => {
  it("is allowed when nothing is open", () => {
    expect(checkCustomerArchive({ openProjects: 0, openRequests: 0, runningContracts: 0 })).toEqual({ ok: true });
  });

  it("is refused while a project is not finished", () => {
    expect(checkCustomerArchive({ openProjects: 1, openRequests: 0, runningContracts: 0 })).toEqual({
      ok: false,
      code: "customer_in_use",
      message: "This customer still has 1 project that is not finished. Finish it first, then archive the customer.",
    });
  });

  it("names everything that is still open, with plurals", () => {
    const refusal = checkCustomerArchive({ openProjects: 2, openRequests: 1, runningContracts: 3 });
    expect(refusal).toMatchObject({ ok: false, code: "customer_in_use" });
    expect(refusal.ok ? "" : refusal.message).toBe(
      "This customer still has 2 projects that are not finished, 1 open maintenance request and 3 running maintenance contracts. Finish them first, then archive the customer.",
    );
  });
});
