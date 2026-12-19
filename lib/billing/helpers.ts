import crypto from "crypto";
import { BillingCycle, Prisma, type PrismaClient } from "@prisma/client";
import { toLocalDateString } from "../format";

export type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Safely rounds any numeric / Prisma.Decimal input to 2 decimal places
 * without floating-point drift.
 */
export function toMoney(
  value: Prisma.Decimal | number | string | null | undefined
): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Serializes Prisma.Decimal or numeric fields into a plain JS number
 * safe for RSC → Client Component & Server Action boundaries.
 */
export function serializeDecimal(
  value: Prisma.Decimal | number | string | null | undefined
): number {
  return toMoney(value);
}

/**
 * Converts a JS number to a fixed 2-decimal Prisma.Decimal for MySQL DECIMAL(12, 2).
 */
export function toPrismaDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(toMoney(value).toFixed(2));
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Dhaka timezone.
 */
export function getDhakaTodayIso(now: Date = new Date()): string {
  return toLocalDateString(now);
}

/**
 * Normalizes a YYYY-MM-DD string or Date into a UTC midnight Date
 * matching Prisma `@db.Date` storage without timezone day drift.
 */
export function parseIsoDateOnly(input: string | Date): Date {
  if (input instanceof Date) {
    const iso = input.toISOString().slice(0, 10);
    return new Date(`${iso}T00:00:00.000Z`);
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
  if (!match) {
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date value: "${input}"`);
    }
    return new Date(`${parsed.toISOString().slice(0, 10)}T00:00:00.000Z`);
  }
  return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`);
}

export function formatDateOnlyIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysToDateOnly(date: Date, days: number): Date {
  const base = parseIsoDateOnly(date);
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Signed integer calendar day delta: `target - base` (negative means overdue).
 */
export function diffCalendarDays(target: Date, base: Date): number {
  const targetMs = parseIsoDateOnly(target).getTime();
  const baseMs = parseIsoDateOnly(base).getTime();
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

function getDaysInUtcMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Advances a calendar billing date by one BillingCycle with safe month-end rollover
 * (e.g. Jan 31 + MONTHLY → Feb 28/29 instead of spilling into March).
 */
export function addBillingCycle(date: Date, cycle: BillingCycle): Date {
  const normalized = parseIsoDateOnly(date);
  const year = normalized.getUTCFullYear();
  const month = normalized.getUTCMonth();
  const day = normalized.getUTCDate();

  let monthsToAdd = 1;
  switch (cycle) {
    case "MONTHLY":
      monthsToAdd = 1;
      break;
    case "QUARTERLY":
      monthsToAdd = 3;
      break;
    case "HALF_YEARLY":
      monthsToAdd = 6;
      break;
    case "YEARLY":
      monthsToAdd = 12;
      break;
  }

  const totalMonths = year * 12 + month + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const clampedDay = Math.min(day, getDaysInUtcMonth(targetYear, targetMonth));

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
}

/**
 * Generates the next sequential invoice number in format `INV-YYYY-XXXX`
 * (e.g., `INV-2026-0001`). Should be invoked inside a transaction.
 */
export async function generateNextInvoiceNumber(
  tx: DbClient,
  issueDate: Date = new Date()
): Promise<string> {
  const year = getDhakaTodayIso(issueDate).slice(0, 4);
  const prefix = `INV-${year}-`;

  const latest = await tx.invoice.findFirst({
    where: {
      invoiceNumber: { startsWith: prefix },
    },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });

  let nextSequence = 1;
  if (latest?.invoiceNumber) {
    const suffix = latest.invoiceNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      nextSequence = parsed + 1;
    }
  }

  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

export function hashSha256(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Compare equal-sized buffers to keep timing uniform before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface GeneratedLicenseKey {
  rawKey: string;
  prefix: string;
  hash: string;
}

/**
 * Generates a cryptographically strong license key:
 * - `prefix`: `CNIT-XXXXXXXX` (13 chars, fits `VarChar(16)`)
 * - `rawKey`: `CNIT-XXXXXXXX-<32hex>` (shown ONCE to admin, never persisted)
 * - `hash`: SHA-256 hex digest stored in `software_instances.licenseKeyHash`
 */
export function generateLicenseKey(): GeneratedLicenseKey {
  const prefixSegment = crypto.randomBytes(4).toString("hex").toUpperCase();
  const secretSegment = crypto.randomBytes(16).toString("hex");
  const prefix = `CNIT-${prefixSegment}`;
  const rawKey = `${prefix}-${secretSegment}`;
  const hash = hashSha256(rawKey);
  return { rawKey, prefix, hash };
}

export function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export function validateWebhookUrl(url: string): string {
  const trimmed = url.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Webhook URL must use http:// or https://");
  }
  // Block cloud metadata IP ranges
  const host = parsed.hostname.toLowerCase();
  if (host === "169.254.169.254" || host === "metadata.google.internal") {
    throw new Error("Webhook URL points to a blocked internal metadata host");
  }
  return parsed.toString();
}
