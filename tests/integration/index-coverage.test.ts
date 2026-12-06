import { beforeAll, describe, expect, it } from "vitest";
import { countUnreadNotifications } from "@/modules/notifications";
import { prisma } from "@/server/db";
import { growWorld, reads, startWorld, world } from "../helpers/busy-world";
import { queriesOf } from "../helpers/queries";

// Every read a screen uses must be able to find its rows through an index.
// Each SQL statement of each read is handed back to PostgreSQL with "EXPLAIN"
// while full-table reads are switched off: PostgreSQL then reads a table from
// end to end only when no index helps with what the statement looks for or
// with its order. Such a read gets slower with every row added.

type PlanNode = {
  "Node Type": string;
  "Relation Name"?: string;
  "Index Name"?: string;
  Filter?: string;
  Plans?: PlanNode[];
};

// Tables that stay small whatever the business does.
const SMALL = new Set(["roles", "permissions", "role_permissions", "project_stages", "completion_evidence_categories", "system_settings"]);

// Reads that list every record that is not archived: all of the table is the answer.
const WHOLE_BY_DESIGN = ["projects filtered by (archived_at IS NULL)", "customers filtered by (archived_at IS NULL)"];

function flatten(node: PlanNode, nodes: PlanNode[] = []): PlanNode[] {
  nodes.push(node);
  for (const child of node.Plans ?? []) flatten(child, nodes);
  return nodes;
}

async function explain(query: string, params: string): Promise<PlanNode[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL enable_seqscan = off");
    const rows = await tx.$queryRawUnsafe<{ "QUERY PLAN": { Plan: PlanNode }[] }[]>(`EXPLAIN (FORMAT JSON) ${query}`, ...(JSON.parse(params) as unknown[]));
    return flatten(rows[0]["QUERY PLAN"][0].Plan);
  });
}

async function plansOf(read: () => Promise<unknown>): Promise<PlanNode[]> {
  const { queries } = await queriesOf(read);
  const nodes: PlanNode[] = [];
  for (const entry of queries) {
    if (/^\s*SELECT/i.test(entry.query)) nodes.push(...(await explain(entry.query, entry.params)));
  }
  return nodes;
}

describe("index coverage", () => {
  beforeAll(async () => {
    await startWorld();
    await growWorld(2);
  }, 300_000);

  it("no read goes through a whole table for lack of an index", async () => {
    const found: Record<string, string[]> = {};
    for (const [name, read] of Object.entries(reads())) {
      const whole = (await plansOf(read))
        .filter((node) => node["Node Type"] === "Seq Scan" && node["Relation Name"] && !SMALL.has(node["Relation Name"]))
        .map((node) => `${node["Relation Name"]}${node.Filter ? ` filtered by ${node.Filter}` : ""}`)
        .filter((line) => !WHOLE_BY_DESIGN.includes(line));
      if (whole.length > 0) found[name] = [...new Set(whole)];
    }
    expect(found).toEqual({});
  }, 120_000);

  // Shown in the header of every page.
  it("the unread count reads only unread notifications", async () => {
    const nodes = await plansOf(() => countUnreadNotifications(world.admin.ctx));

    expect(nodes.map((node) => node["Index Name"]).filter(Boolean)).toEqual(["notifications_unread"]);
  });
});
