import { searchCustomers } from "@/modules/customers";
import { listProjects, searchElevators } from "@/modules/projects";
import { searchTasks } from "@/modules/tasks";
import type { AccessContext } from "@/server/policy/can";

// The header search (specification §6, X-006): projects, tasks, elevators and
// customers by name or reference. Each part comes from the module that owns
// it and holds only what the viewer may see.
const MOST = 8;

export async function searchEverything(ctx: AccessContext, query: string) {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return { q, projects: [], tasks: [], elevators: [], customers: [] };
  const [projects, tasks, elevators, customers] = await Promise.all([
    listProjects(ctx, { q }),
    searchTasks(ctx, q, MOST),
    searchElevators(ctx, q, MOST),
    searchCustomers(ctx, q, MOST),
  ]);
  return {
    q,
    projects: projects.slice(0, MOST).map((project) => ({ id: project.id, name: project.name, detail: project.customerName })),
    tasks,
    elevators,
    customers,
  };
}
