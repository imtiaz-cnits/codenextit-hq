"use server";

import { revalidatePath } from "next/cache";
import type { Prisma, TransactionType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const TRANSACTION_TYPE_VALUES = [
  "INCOME",
  "EXPENSE",
  "INVESTMENT",
  "FOUNDER_REPAYMENT",
] as const;

const listTransactionsFilterSchema = z
  .object({
    startDate: z.string().trim().optional(),
    endDate: z.string().trim().optional(),
    type: z.enum(TRANSACTION_TYPE_VALUES).optional(),
    category: z.string().trim().max(80).optional(),
    search: z.string().trim().max(120).optional(),
  })
  .optional();

const transactionInputSchema = z.object({
  type: z.enum(TRANSACTION_TYPE_VALUES),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  category: z.string().trim().min(1, "Category is required").max(80),
  description: z
    .string()
    .trim()
    .max(3000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  date: z.string().trim().min(8, "Date is required"),
  clientId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  employeeId: z.string().uuid().optional().nullable(),
  founderUserId: z.string().uuid().optional().nullable(),
});

const updateTransactionSchema = transactionInputSchema
  .omit({ currency: true })
  .extend({
    id: z.string().uuid("Invalid transaction ID"),
    currency: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
      .optional(),
  });

export interface SerializedTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  date: string;
  clientId: string | null;
  clientName: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  employeeId: string | null;
  employeeName: string | null;
  founderUserId: string | null;
  founderName: string | null;
  recordedById: string | null;
  recordedByName: string | null;
  paymentId: string | null;
  createdAt: string;
}

export interface FounderEquityRow {
  founderUserId: string | null;
  founderName: string;
  founderEmail: string | null;
  totalInvested: number;
  totalRepaid: number;
  remainingDue: number;
}

export interface TransactionsLedgerSummary {
  incomeBDT: number;
  expenseBDT: number;
  netBDT: number;
}

export interface TransactionsLedgerPayload {
  transactions: SerializedTransaction[];
  summary: TransactionsLedgerSummary;
  founderEquity: FounderEquityRow[];
}

export async function listTransactions(
  filter?: z.input<typeof listTransactionsFilterSchema>
): Promise<ActionResult<TransactionsLedgerPayload>> {
  try {
    await requireModule("finance_transactions");
    const parsed = listTransactionsFilterSchema.safeParse(filter);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const f = parsed.data;
    const where: Prisma.TransactionWhereInput = {};
    if (f?.type) where.type = f.type;
    if (f?.category && f.category !== "all") where.category = f.category;

    if (f?.startDate || f?.endDate) {
      where.date = {};
      if (f.startDate) where.date.gte = parseIsoDateOnly(f.startDate);
      if (f.endDate) where.date.lte = parseIsoDateOnly(f.endDate);
    }

    if (f?.search) {
      where.OR = [
        { description: { contains: f.search } },
        { category: { contains: f.search } },
        { client: { companyName: { contains: f.search } } },
        { invoice: { invoiceNumber: { contains: f.search } } },
        { founderUser: { name: { contains: f.search } } },
      ];
    }

    const [rows, equityRows] = await Promise.all([
      prisma.transaction.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          type: true,
          amount: true,
          currency: true,
          category: true,
          description: true,
          date: true,
          clientId: true,
          invoiceId: true,
          employeeId: true,
          founderUserId: true,
          recordedById: true,
          paymentId: true,
          createdAt: true,
          client: { select: { companyName: true } },
          invoice: { select: { invoiceNumber: true } },
          employee: { select: { fullName: true } },
          founderUser: { select: { name: true } },
          recordedBy: { select: { name: true } },
        },
      }),
      prisma.transaction.findMany({
        where: {
          currency: "BDT",
          type: { in: ["INVESTMENT", "FOUNDER_REPAYMENT"] },
        },
        select: {
          type: true,
          amount: true,
          founderUserId: true,
          founderUser: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    let incomeBDT = 0;
    let expenseBDT = 0;

    const transactions: SerializedTransaction[] = rows.map((row) => {
      const amt = serializeDecimal(row.amount);
      if (row.currency === "BDT") {
        if (row.type === "INCOME") {
          incomeBDT = toMoney(incomeBDT + amt);
        } else if (row.type === "EXPENSE") {
          expenseBDT = toMoney(expenseBDT + amt);
        }
      }

      return {
        id: row.id,
        type: row.type,
        amount: amt,
        currency: row.currency,
        category: row.category,
        description: row.description,
        date: formatDateOnlyIso(row.date),
        clientId: row.clientId,
        clientName: row.client?.companyName ?? null,
        invoiceId: row.invoiceId,
        invoiceNumber: row.invoice?.invoiceNumber ?? null,
        employeeId: row.employeeId,
        employeeName: row.employee?.fullName ?? null,
        founderUserId: row.founderUserId,
        founderName: row.founderUser?.name ?? null,
        recordedById: row.recordedById,
        recordedByName: row.recordedBy?.name ?? null,
        paymentId: row.paymentId,
        createdAt: row.createdAt.toISOString(),
      };
    });

    // Dynamic Founder Equity grouped by real User FK (zero hardcoded names)
    const founderMap = new Map<string, FounderEquityRow>();
    for (const eq of equityRows) {
      const key = eq.founderUserId ?? "unassigned";
      const current = founderMap.get(key) ?? {
        founderUserId: eq.founderUserId,
        founderName: eq.founderUser?.name ?? "Unassigned Founder",
        founderEmail: eq.founderUser?.email ?? null,
        totalInvested: 0,
        totalRepaid: 0,
        remainingDue: 0,
      };
      const amt = serializeDecimal(eq.amount);
      if (eq.type === "INVESTMENT") {
        current.totalInvested = toMoney(current.totalInvested + amt);
      } else {
        current.totalRepaid = toMoney(current.totalRepaid + amt);
      }
      current.remainingDue = toMoney(current.totalInvested - current.totalRepaid);
      founderMap.set(key, current);
    }

    const founderEquity = Array.from(founderMap.values()).sort(
      (a, b) => b.remainingDue - a.remainingDue
    );

    return ok({
      transactions,
      summary: {
        incomeBDT,
        expenseBDT,
        netBDT: toMoney(incomeBDT - expenseBDT),
      },
      founderEquity,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load transactions");
  }
}

export async function createTransaction(
  input: z.input<typeof transactionInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireModule("finance_transactions");
    const parsed = transactionInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    if ((d.type === "INVESTMENT" || d.type === "FOUNDER_REPAYMENT") && !d.founderUserId) {
      return fail("Please select the founder account for this equity entry.");
    }

    const created = await prisma.transaction.create({
      data: {
        type: d.type,
        amount: toPrismaDecimal(d.amount),
        ...(d.currency ? { currency: d.currency } : {}),
        category: d.category.toLowerCase().replace(/\s+/g, "_"),
        description: d.description,
        date: parseIsoDateOnly(d.date),
        clientId: d.clientId ?? null,
        invoiceId: d.invoiceId ?? null,
        employeeId: d.employeeId ?? null,
        founderUserId: d.founderUserId ?? null,
        recordedById: ctx.userId,
      },
      select: { id: true },
    });

    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok({ id: created.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to record transaction");
  }
}

export async function updateTransaction(
  input: z.input<typeof updateTransactionSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("finance_transactions");
    const parsed = updateTransactionSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    if ((d.type === "INVESTMENT" || d.type === "FOUNDER_REPAYMENT") && !d.founderUserId) {
      return fail("Please select the founder account for this equity entry.");
    }

    const existing = await prisma.transaction.findUnique({
      where: { id: d.id },
      select: { id: true, paymentId: true },
    });
    if (!existing) {
      return fail("Transaction not found.");
    }
    if (existing.paymentId !== null) {
      return fail(
        "This ledger entry is linked to a verified payment. Manage it from Invoices / Payments instead."
      );
    }

    await prisma.transaction.update({
      where: { id: d.id },
      data: {
        type: d.type,
        amount: toPrismaDecimal(d.amount),
        ...(d.currency ? { currency: d.currency } : {}),
        category: d.category.toLowerCase().replace(/\s+/g, "_"),
        description: d.description,
        date: parseIsoDateOnly(d.date),
        clientId: d.clientId ?? null,
        invoiceId: d.invoiceId ?? null,
        employeeId: d.employeeId ?? null,
        founderUserId: d.founderUserId ?? null,
      },
    });

    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update transaction");
  }
}

export async function deleteTransaction(
  id: string
): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("finance_transactions");
    if (!z.string().uuid().safeParse(id).success) {
      return fail("Invalid transaction ID.");
    }

    const existing = await prisma.transaction.findUnique({
      where: { id },
      select: { id: true, paymentId: true },
    });
    if (!existing) {
      return fail("Transaction not found.");
    }
    if (existing.paymentId !== null) {
      return fail(
        "This ledger entry is linked to a verified payment. Manage it from Invoices / Payments instead."
      );
    }

    await prisma.transaction.delete({ where: { id } });

    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete transaction");
  }
}
