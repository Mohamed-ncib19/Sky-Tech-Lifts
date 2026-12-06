import { beforeAll, describe, expect, it } from "vitest";
import { login, resolveSession } from "@/modules/identity";
import { growWorld, reads, startWorld, world } from "../helpers/busy-world";
import { TEST_PASSWORD } from "../helpers/factories";
import { countQueries, queriesOf } from "../helpers/queries";

// No read may send more SQL statements because there is more data (the "N+1"
// mistake: one statement for a list, then one more per row). Every read a
// screen uses is counted on a small world and again after the world has more
// than doubled; the two counts must be equal.

async function measure() {
  const counts: Record<string, number> = {};
  for (const [name, read] of Object.entries(reads())) counts[name] = await countQueries(read);
  return counts;
}

describe("query budget", () => {
  let small: Record<string, number>;
  let large: Record<string, number>;

  beforeAll(async () => {
    await startWorld();
    await growWorld(2);
    small = await measure();
    await growWorld(3);
    large = await measure();
    if (process.env.PRINT_QUERY_COUNTS) console.log(`QUERY_COUNTS ${JSON.stringify({ small, large })}`);
  }, 300_000);

  it("counts something for every read", () => {
    for (const [name, count] of Object.entries(small)) expect(count, name).toBeGreaterThan(0);
  });

  it("no read sends more statements when there is more data", () => {
    expect(large).toEqual(small);
  });

  // Paid on every page and every action, by every signed-in person.
  it("a request finds its session, person and permissions in one statement, without reading the password", async () => {
    for (const who of [world.chief.user, { id: world.client.userId, email: "contact@big.example" }]) {
      const password = who.id === world.client.userId ? "Client-initial-7" : TEST_PASSWORD;
      const signedIn = await login({ identifier: who.email, password });
      if (!signedIn.ok) throw new Error("sign-in failed");

      const { result, queries } = await queriesOf(() => resolveSession(signedIn.sessionToken));

      expect(result?.user.id).toBe(who.id);
      expect(result?.ctx.permissions.size).toBeGreaterThan(0);
      expect(queries).toHaveLength(1);
      expect(queries[0].query).not.toContain("password_hash");
    }
    expect((await resolveSession("not-a-session"))).toBeNull();
  });

  it("no read needs more than ten statements", () => {
    const heavy = Object.entries(large).filter(([, count]) => count > 10);
    expect(heavy).toEqual([]);
  });
});
