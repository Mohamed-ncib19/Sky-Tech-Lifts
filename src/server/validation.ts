import type { z } from "zod";
import { ValidationError } from "@/server/errors";

// Parses service input. The first problem becomes the message shown to the user.
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError("invalid_input", result.error.issues[0].message);
  return result.data;
}

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
