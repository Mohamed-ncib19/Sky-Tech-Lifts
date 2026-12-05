import { notFound } from "next/navigation";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import type { FormState } from "@/ui/form-state";

export const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
export const optional = (formData: FormData, name: string) => text(formData, name) || undefined;

// "2027-03-31" from a date input → that calendar day (UTC midnight).
export function optionalDate(formData: FormData, name: string): Date | undefined {
  const value = text(formData, name);
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

// Empty → undefined; anything else → a number the service then validates.
export function optionalNumber(formData: FormData, name: string): number | undefined {
  const value = text(formData, name);
  return value ? Number(value) : undefined;
}

// A rule broken by the user becomes a message on the form; anything else is a bug.
export function failure(error: unknown): FormState {
  if (error instanceof AppError) return { error: error.message };
  throw error;
}

// For pages: a record the caller may not see is indistinguishable from a missing one.
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) notFound();
    throw error;
  }
}
