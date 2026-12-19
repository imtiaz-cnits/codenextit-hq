"use server";

import { revalidatePath } from "next/cache";
import type { Prisma, SalarySheetStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireModule } from "@/lib/rbac";
import {
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const periodSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
});

const allowancesSchema = z.object({
  transport: z.coerce.number().min(0).default(0),
  medical: z.coerce.number().min(0).default(0),
  mobile: z.coerce.number().min(0).default(0),
  bonus: z.coerce.number().min(0).default(0),
  other: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(1000).optional().default(""),
  paymentMethod: z.string().trim().max(64).optional().default(""),
});

const createManualSheetSchema = z.object({
  employeeId: z.string().uuid("Employee is required"),
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  baseSalary: z.coerce.number().min(0),
  allowances: allowancesSchema,
  deductions: z.coerce.number().min(0).default(0),
  status: z.enum(["DRAFT", "APPROVED"]).default("DRAFT"),
});

const updateSalarySheetSchema = z.object({
  id: z.string().uuid("Invalid salary sheet ID"),
  baseSalary: z.coerce.number().min(0),
  allowances: allowancesSchema,
  deductions: z.coerce.number().min(0).default(0),
  status: z.enum(["DRAFT", "APPROVED"]),
});

const markPaidSchema = z.object({
  sheetId: z.string().uuid("Invalid salary sheet ID"),
  paymentMethod: z.enum(["BANK_TRANSFER", "BKASH", "NAGAD", "CASH", "OTHER"]).default("BANK_TRANSFER"),
  paidAt: z.string().trim().min(8, "Payment date is required"),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export interface PayrollAllowances {
  transport: number;
  medical: number;
  mobile: number;
  bonus: number;
  other: number;
  notes: string;
  paymentMethod: string;
}

export interface SerializedSalarySheet {
  id: string;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  employeeEmail: string | null;
  employeeDesignation: string | null;
  employeeDepartment: string;
  employeeAvatarUrl: string | null;
  currency: string;
  month: string; // YYYY-MM
  baseSalary: number;
  allowances: PayrollAllowances;
  totalAllowances: number;
  grossSalary: number;
  deductions: number;
  netPayable: number;
  status: SalarySheetStatus;
  paidAt: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface PayrollDashboardPayload {
  month: number;
  year: number;
  monthKey: string;
  isAdmin: boolean;
  sheets: SerializedSalarySheet[];
  activeEmployees: Array<{
    id: string;
    fullName: string;
    designation: string | null;
    department: string;
    baseSalary: number;
    currency: string;
  }>;
  summary: {
    totalGross: number;
    totalDeductions: number;
    totalNetPayable: number;
    totalPaid: number;
    totalPending: number;
    paidCount: number;
    pendingCount: number;
  };
}

function toMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseAllowances(raw: Prisma.JsonValue): PayrollAllowances {
  const rec =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const num = (v: unknown) =>
    typeof v === "number" || typeof v === "string" ? toMoney(v) : 0;
  return {
    transport: num(rec.transport),
    medical: num(rec.medical),
    mobile: num(rec.mobile),
    bonus: num(rec.bonus),
    other: num(rec.other),
    notes: typeof rec.notes === "string" ? rec.notes : "",
    paymentMethod: typeof rec.paymentMethod === "string" ? rec.paymentMethod : "",
  };
}

function sumAllowances(a: PayrollAllowances): number {
  return toMoney(a.transport + a.medical + a.mobile + a.bonus + a.other);
}

export async function listSalarySheets(input?: {
  month?: number;
  year?: number;
}): Promise<ActionResult<PayrollDashboardPayload>> {
  try {
    const ctx = await requireModule("payroll");
    const isAdmin = ctx.access.isAdmin;

    const todayIso = getDhakaTodayIso();
    const defaultYear = Number.parseInt(todayIso.slice(0, 4), 10);
    const defaultMonth = Number.parseInt(todayIso.slice(5, 7), 10);

    const parsed = periodSchema.safeParse({
      month: input?.month ?? defaultMonth,
      year: input?.year ?? defaultYear,
    });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { month, year } = parsed.data;
    const monthKey = toMonthKey(year, month);

    let selfEmployeeId: string | null = null;
    if (!isAdmin) {
      const selfEmp = await prisma.employee.findUnique({
        where: { userId: ctx.userId },
        select: { id: true },
      });
      selfEmployeeId = selfEmp?.id ?? "__none__";
    }

    const [sheetsRaw, employeesRaw] = await Promise.all([
      prisma.salarySheet.findMany({
        where: {
          month: monthKey,
          ...(isAdmin ? {} : { employeeId: selfEmployeeId ?? "__none__" }),
        },
        orderBy: [{ status: "asc" }, { employee: { fullName: "asc" } }],
        select: {
          id: true,
          employeeId: true,
          month: true,
          baseSalary: true,
          allowances: true,
          deductions: true,
          netPayable: true,
          status: true,
          paidAt: true,
          createdAt: true,
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              email: true,
              designation: true,
              department: true,
              avatarUrl: true,
              currency: true,
              user: { select: { image: true } },
            },
          },
          recordedBy: { select: { name: true } },
        },
      }),
      isAdmin
        ? prisma.employee.findMany({
            where: { status: { notIn: ["DISABLED", "TERMINATED"] } },
            orderBy: { fullName: "asc" },
            select: {
              id: true,
              fullName: true,
              designation: true,
              department: true,
              baseSalary: true,
              currency: true,
            },
          })
        : Promise.resolve([]),
    ]);

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNetPayable = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let paidCount = 0;
    let pendingCount = 0;

    const sheets: SerializedSalarySheet[] = sheetsRaw.map((s) => {
      const base = serializeDecimal(s.baseSalary);
      const allowances = parseAllowances(s.allowances);
      const totalAllowances = sumAllowances(allowances);
      const grossSalary = toMoney(base + totalAllowances);
      const deductions = serializeDecimal(s.deductions);
      const netPayable = serializeDecimal(s.netPayable);

      totalGross = toMoney(totalGross + grossSalary);
      totalDeductions = toMoney(totalDeductions + deductions);
      totalNetPayable = toMoney(totalNetPayable + netPayable);
      if (s.status === "PAID") {
        totalPaid = toMoney(totalPaid + netPayable);
        paidCount += 1;
      } else {
        totalPending = toMoney(totalPending + netPayable);
        pendingCount += 1;
      }

      return {
        id: s.id,
        employeeId: s.employeeId,
        employeeCode: s.employee.employeeCode,
        employeeName: s.employee.fullName,
        employeeEmail: s.employee.email,
        employeeDesignation: s.employee.designation,
        employeeDepartment: s.employee.department,
        employeeAvatarUrl: s.employee.avatarUrl ?? s.employee.user?.image ?? null,
        currency: s.employee.currency,
        month: s.month,
        baseSalary: base,
        allowances,
        totalAllowances,
        grossSalary,
        deductions,
        netPayable,
        status: s.status,
        paidAt: s.paidAt?.toISOString() ?? null,
        recordedByName: s.recordedBy?.name ?? null,
        createdAt: s.createdAt.toISOString(),
      };
    });

    return ok({
      month,
      year,
      monthKey,
      isAdmin,
      sheets,
      activeEmployees: employeesRaw.map((e) => ({
        id: e.id,
        fullName: e.fullName,
        designation: e.designation,
        department: e.department,
        baseSalary: serializeDecimal(e.baseSalary),
        currency: e.currency,
      })),
      summary: {
        totalGross,
        totalDeductions,
        totalNetPayable,
        totalPaid,
        totalPending,
        paidCount,
        pendingCount,
      },
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load salary sheets");
  }
}

export async function generateMonthlyPayroll(
  input: z.input<typeof periodSchema>
): Promise<ActionResult<{ createdCount: number; skippedCount: number }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = periodSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const monthKey = toMonthKey(parsed.data.year, parsed.data.month);

    const [activeEmployees, existingSheets] = await Promise.all([
      prisma.employee.findMany({
        where: { status: { in: ["ACTIVE", "ON_LEAVE"] } },
        select: { id: true, baseSalary: true },
      }),
      prisma.salarySheet.findMany({
        where: { month: monthKey },
        select: { employeeId: true },
      }),
    ]);

    const existingEmpIds = new Set(existingSheets.map((s) => s.employeeId));
    const toCreate = activeEmployees.filter((e) => !existingEmpIds.has(e.id));

    if (toCreate.length > 0) {
      const emptyAllowances: PayrollAllowances = {
        transport: 0,
        medical: 0,
        mobile: 0,
        bonus: 0,
        other: 0,
        notes: "",
        paymentMethod: "",
      };

      await prisma.salarySheet.createMany({
        data: toCreate.map((emp) => ({
          employeeId: emp.id,
          month: monthKey,
          baseSalary: emp.baseSalary,
          allowances: emptyAllowances as unknown as Prisma.InputJsonValue,
          deductions: toPrismaDecimal(0),
          netPayable: emp.baseSalary,
          status: "DRAFT",
          recordedById: ctx.userId,
        })),
        skipDuplicates: true,
      });
    }

    revalidatePath("/payroll");
    return ok({
      createdCount: toCreate.length,
      skippedCount: activeEmployees.length - toCreate.length,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to generate monthly payroll");
  }
}

export async function createManualSalarySheet(
  input: z.input<typeof createManualSheetSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = createManualSheetSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const monthKey = toMonthKey(d.year, d.month);

    const existing = await prisma.salarySheet.findUnique({
      where: { employeeId_month: { employeeId: d.employeeId, month: monthKey } },
      select: { id: true },
    });
    if (existing) {
      return fail(`A salary sheet already exists for this employee in ${monthKey}.`);
    }

    const totalAllowances = sumAllowances(d.allowances);
    const netPayable = toMoney(Math.max(0, d.baseSalary + totalAllowances - d.deductions));

    const created = await prisma.salarySheet.create({
      data: {
        employeeId: d.employeeId,
        month: monthKey,
        baseSalary: toPrismaDecimal(d.baseSalary),
        allowances: d.allowances as unknown as Prisma.InputJsonValue,
        deductions: toPrismaDecimal(d.deductions),
        netPayable: toPrismaDecimal(netPayable),
        status: d.status,
        recordedById: ctx.userId,
      },
      select: { id: true },
    });

    revalidatePath("/payroll");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create salary sheet");
  }
}

export async function updateSalarySheet(
  input: z.input<typeof updateSalarySheetSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = updateSalarySheetSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const existing = await prisma.salarySheet.findUnique({
      where: { id: d.id },
      select: { id: true, status: true },
    });
    if (!existing) return fail("Salary sheet not found.");
    if (existing.status === "PAID") {
      return fail("Paid salary sheets are locked and cannot be edited.");
    }

    const totalAllowances = sumAllowances(d.allowances);
    const netPayable = toMoney(Math.max(0, d.baseSalary + totalAllowances - d.deductions));

    await prisma.salarySheet.update({
      where: { id: d.id },
      data: {
        baseSalary: toPrismaDecimal(d.baseSalary),
        allowances: d.allowances as unknown as Prisma.InputJsonValue,
        deductions: toPrismaDecimal(d.deductions),
        netPayable: toPrismaDecimal(netPayable),
        status: d.status,
      },
    });

    revalidatePath("/payroll");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update salary sheet");
  }
}

/**
 * Atomically marks a SalarySheet as PAID and posts an idempotent EXPENSE entry
 * in the double-entry Transaction ledger inside a single Prisma transaction.
 */
export async function markSalaryPaid(
  input: z.input<typeof markPaidSchema>
): Promise<ActionResult<{ id: string; ledgerPosted: boolean }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = markPaidSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const paidDateOnly = parseIsoDateOnly(d.paidAt);

    const outcome = await prisma.$transaction(async (tx) => {
      const sheet = await tx.salarySheet.findUnique({
        where: { id: d.sheetId },
        include: {
          employee: { select: { id: true, fullName: true, currency: true } },
        },
      });

      if (!sheet) {
        throw new Error("Salary sheet not found.");
      }

      if (sheet.status === "PAID") {
        return { id: sheet.id, ledgerPosted: false };
      }

      const existingAllowances = parseAllowances(sheet.allowances);
      const mergedAllowances: PayrollAllowances = {
        ...existingAllowances,
        paymentMethod: d.paymentMethod,
        notes: d.notes ? [existingAllowances.notes, d.notes].filter(Boolean).join(" | ") : existingAllowances.notes,
      };

      await tx.salarySheet.update({
        where: { id: sheet.id },
        data: {
          status: "PAID",
          paidAt: paidDateOnly,
          recordedById: ctx.userId,
          allowances: mergedAllowances as unknown as Prisma.InputJsonValue,
        },
      });

      // Idempotency guard: prevent duplicate ledger expense for the same employee + month
      const payrollTag = `[Payroll ${sheet.month}]`;
      const existingLedger = await tx.transaction.findFirst({
        where: {
          type: "EXPENSE",
          category: "salary",
          employeeId: sheet.employeeId,
          description: { contains: payrollTag },
        },
        select: { id: true },
      });

      let ledgerPosted = false;
      if (!existingLedger && serializeDecimal(sheet.netPayable) > 0) {
        await tx.transaction.create({
          data: {
            type: "EXPENSE",
            amount: sheet.netPayable,
            currency: sheet.employee.currency || "BDT",
            category: "salary",
            description: `Salary payout for ${sheet.employee.fullName} ${payrollTag} via ${d.paymentMethod.replace(/_/g, " ")}${d.notes ? ` — ${d.notes}` : ""}`,
            date: paidDateOnly,
            employeeId: sheet.employeeId,
            recordedById: ctx.userId,
          },
        });
        ledgerPosted = true;
      }

      return { id: sheet.id, ledgerPosted };
    });

    revalidatePath("/payroll");
    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok(outcome);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to mark salary sheet as paid");
  }
}

export async function deleteSalarySheet(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireAdmin();
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid salary sheet ID.");

    const existing = await prisma.salarySheet.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!existing) return fail("Salary sheet not found.");
    if (existing.status === "PAID") {
      return fail("Paid salary sheets cannot be deleted to preserve financial ledger integrity.");
    }

    await prisma.salarySheet.delete({ where: { id } });
    revalidatePath("/payroll");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete salary sheet");
  }
}
