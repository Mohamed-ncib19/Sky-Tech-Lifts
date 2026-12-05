import { getEmployeeFigures } from "@/modules/identity";
import { getProjectFigures } from "@/modules/projects";
import type { AccessContext } from "@/server/policy/can";

// Figures for the administration dashboard. This module owns no data: each
// group comes from the module that owns it, and is null when the caller's
// permissions do not cover it.
export async function getAdminDashboard(ctx: AccessContext) {
  const [projectFigures, employees] = await Promise.all([getProjectFigures(ctx), getEmployeeFigures(ctx)]);
  return {
    projects: projectFigures?.projects ?? null,
    elevators: projectFigures?.elevators ?? null,
    recentProjects: projectFigures?.recentProjects ?? null,
    delayedProjects: projectFigures?.delayedProjects ?? null,
    employees,
  };
}
