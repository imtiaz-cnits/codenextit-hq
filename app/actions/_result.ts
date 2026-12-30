import type { ZodError } from "zod";
import { AuthError } from "@/lib/rbac";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(error: string): ActionResult<T> {
  return { ok: false, error };
}

export function formatZodError(error: ZodError): string {
  const first = error.issues[0];
  if (!first) return "Validation failed.";
  const pathPrefix = first.path.length > 0 ? `${first.path.join(".")}: ` : "";
  return `${pathPrefix}${first.message}`;
}

function isInternalDatabaseError(err: Error): boolean {
  const name = err.name ?? "";
  const code = (err as { code?: unknown }).code;
  if (name.startsWith("Prisma")) return true;
  if (typeof code === "string" && /^P\d{4}$/.test(code)) return true;
  if (
    err.message.includes("Invalid `prisma.") ||
    err.message.includes("Foreign key constraint") ||
    err.message.includes("Unique constraint failed") ||
    err.message.includes("ECONNREFUSED") ||
    err.message.includes("Access denied")
  ) {
    return true;
  }
  return false;
}

export function handleActionError<T = never>(
  err: unknown,
  fallbackMessage: string
): ActionResult<T> {
  if (err instanceof AuthError) {
    return fail(err.message);
  }
  if (err instanceof Error && err.message) {
    if (isInternalDatabaseError(err)) {
      console.error(fallbackMessage, err);
      return fail(fallbackMessage);
    }
    return fail(err.message);
  }
  console.error(fallbackMessage, err);
  return fail(fallbackMessage);
}
