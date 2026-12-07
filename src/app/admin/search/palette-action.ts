"use server";

import { requireArea } from "@/modules/identity/session";
import { searchEverything } from "@/modules/search";

export type PaletteHit = { id: string; label: string; detail: string; group: string };

// Results for the command palette (Ctrl K): the same search as the Search page,
// limited to what the person may open. The id of each hit is the address to open.
export async function paletteSearch(query: string): Promise<PaletteHit[]> {
  const session = await requireArea("admin");
  const found = await searchEverything(session.ctx, query);
  return [
    ...found.projects.map((hit) => ({ id: `/admin/projects/${hit.id}`, label: hit.name, detail: hit.detail, group: "Projects" })),
    ...found.tasks.map((hit) => ({ id: `/admin/tasks/${hit.id}`, label: hit.name, detail: hit.detail, group: "Tasks" })),
    ...found.elevators.map((hit) => ({ id: `/admin/elevators/${hit.id}`, label: hit.name, detail: hit.detail, group: "Elevators" })),
    ...found.customers.map((hit) => ({ id: `/admin/customers/${hit.id}`, label: hit.name, detail: hit.detail, group: "Clients & buildings" })),
  ];
}
