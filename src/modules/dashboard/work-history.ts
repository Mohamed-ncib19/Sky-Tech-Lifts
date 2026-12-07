import { summarizeCompletionsOf } from "@/modules/completions";
import { getEmployee } from "@/modules/identity";
import { summarizeVisitsOf } from "@/modules/maintenance";
import { summarizeProjectsOf } from "@/modules/projects";
import { summarizeTasksOf } from "@/modules/tasks";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { managesAccounts } from "@/server/policy/accounts";
import type { AccessContext } from "@/server/policy/can";
import { isUuid } from "@/server/validation";

// The work and performance history of one employee (CHF-09), for the people
// who manage accounts. This module owns no data: each part comes from the
// module that owns it.
export async function getEmployeeWorkHistory(ctx: AccessContext, userId: string) {
  if (!managesAccounts(ctx)) throw new ForbiddenError();
  if (!isUuid(userId)) throw new NotFoundError();
  const [employee, projects, tasks, visits, completions] = await Promise.all([
    getEmployee(ctx, userId),
    summarizeProjectsOf(ctx, userId),
    summarizeTasksOf(ctx, userId),
    summarizeVisitsOf(ctx, userId),
    summarizeCompletionsOf(ctx, userId),
  ]);
  return { employee: { id: employee.id, fullName: employee.fullName }, projects, tasks, visits, completions };
}
