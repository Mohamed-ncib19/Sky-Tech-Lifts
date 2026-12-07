import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { managesAccounts } from "@/server/policy/accounts";
import type { AccessContext } from "@/server/policy/can";

// The final completions a person submitted (CHF-09): how many, how many were
// approved and how many were returned (rejected, more photos or corrections asked).
export async function summarizeCompletionsOf(ctx: AccessContext, userId: string) {
  if (!managesAccounts(ctx)) throw new ForbiddenError();
  const rows = await prisma.projectCompletionSubmission.groupBy({ by: ["status"], where: { submittedById: userId }, _count: { _all: true } });
  const of = (keep: (status: string) => boolean) => rows.filter((row) => keep(row.status)).reduce((sum, row) => sum + row._count._all, 0);
  return {
    submitted: of(() => true),
    approved: of((status) => status === "approved"),
    returned: of((status) => status !== "approved" && status !== "pending_review"),
  };
}
