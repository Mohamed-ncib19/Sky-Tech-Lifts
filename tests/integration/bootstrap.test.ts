import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { login } from "@/server/services/auth";
import { ensureFirstSuperAdmin } from "@/server/services/bootstrap";
import { contextFor } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const first = { email: "Owner@Example.test", password: "First-admin-pass-1", fullName: "Company Owner" };

describe("ensureFirstSuperAdmin", () => {
  it("creates a super admin who can sign in and must change the password", async () => {
    const result = await ensureFirstSuperAdmin(prisma, first);
    expect(result.created).toBe(true);

    const session = await login({ identifier: "owner@example.test", password: "First-admin-pass-1" });
    expect(session.ok && session.mustChangePassword).toBe(true);
    const owner = await prisma.user.findUniqueOrThrow({ where: { email: "owner@example.test" } });
    expect((await contextFor(owner.id)).permissions.has("role.manage")).toBe(true);
  });

  it("does nothing when a super admin already exists", async () => {
    await ensureFirstSuperAdmin(prisma, first);
    const second = await ensureFirstSuperAdmin(prisma, { ...first, email: "other@example.test" });

    expect(second.created).toBe(false);
    expect(await prisma.user.count()).toBe(1);
  });

  it("refuses a weak first password", async () => {
    await expect(ensureFirstSuperAdmin(prisma, { ...first, password: "short" })).rejects.toMatchObject({
      code: "invalid_input",
    });
  });
});
