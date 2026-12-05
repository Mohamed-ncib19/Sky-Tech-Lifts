import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { nextReference } from "@/server/services/references";
import { resetDb } from "../helpers/db";

beforeEach(resetDb);

const next = (prefix: string, options?: { year?: number; width?: number }) =>
  prisma.$transaction((tx) => nextReference(tx, prefix, options));

describe("nextReference", () => {
  it("starts at 1 with the prefix, year and zero padding", async () => {
    expect(await next("PRJ", { year: 2026, width: 4 })).toBe("PRJ-2026-0001");
  });

  it("counts upwards", async () => {
    await next("PRJ", { year: 2026, width: 4 });
    expect(await next("PRJ", { year: 2026, width: 4 })).toBe("PRJ-2026-0002");
  });

  it("counts each prefix separately", async () => {
    await next("PRJ", { year: 2026, width: 4 });
    expect(await next("MR", { year: 2026, width: 5 })).toBe("MR-2026-00001");
  });

  it("starts again each year", async () => {
    await next("PRJ", { year: 2026, width: 4 });
    expect(await next("PRJ", { year: 2027, width: 4 })).toBe("PRJ-2027-0001");
  });

  it("uses the current year by default", async () => {
    expect(await next("TSK")).toBe(`TSK-${new Date().getFullYear()}-00001`);
  });

  it("never hands out the same reference twice under concurrency", async () => {
    const references = await Promise.all(Array.from({ length: 20 }, () => next("INT", { year: 2026 })));
    expect(new Set(references).size).toBe(20);
  });
});
