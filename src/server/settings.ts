import { prisma, type Tx } from "./db";

// A system setting kept as one JSON value under its key, for the modules that
// keep a small choice of their own (who receives new maintenance work...).
// The module validates what it reads and decides who may write.

export async function readSetting(key: string, db: Tx = prisma): Promise<unknown> {
  const row = await db.systemSetting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? null;
}

export async function writeSetting(tx: Tx, key: string, value: Record<string, string | null>, userId: string): Promise<void> {
  await tx.systemSetting.upsert({
    where: { key },
    create: { key, value, updatedById: userId },
    update: { value, updatedById: userId },
  });
}
