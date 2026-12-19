"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";
import type { FounderEquityRow } from "./transactions";

const reportFilterSchema = z
  .object({
    startDate: z.string().trim().min(8).optional(),
    endDate: z.string().trim().min(8).optional(),
  })
  .optional();

export interface MonthlyPnlPoint {
  month: string; // YYYY-MM
  income: number;
  expense: number;
  net: number;
}

export interface ExpenseBreakdownRow {
  category: string;
  currency: string;
  totalAmount: number;
  count: number;
}

export interface ClientDueRow {
  clientId: string;
  companyName: string;
  currency: string;
  totalInvoiced: number;
  totalPaid: number;
  outstandingDue: number;
  unpaidInvoicesCount: number;
}

export interface FinancialReportData {
  startDate: string;
  endDate: string;
  kpis: {
    totalClientDuesBDT: number;
    totalClientDuesUSD: number;
    totalFounderDueBDT: number;
    currentMonthIncomeBDT: number;
    currentMonthExpenseBDT: number;
    currentMonthNetBDT: number;
    rangeExpenseTotalBDT: number;
    rangeExpenseTotalUSD: number;
  };
  monthlyPnl: MonthlyPnlPoint[];
  expenseBreakdown: ExpenseBreakdownRow[];
  clientDues: ClientDueRow[];
  founderEquity: FounderEquityRow[];
}

function getDefaultDateRange(): { startDate: string; endDate: string } {
  const endDate = getDhakaTodayIso();
  const endObj = parseIsoDateOnly(endDate);
  const startObj = new Date(endObj.getTime() - 30 * 24 * 60 * 60 * 1000);
  return {
    startDate: formatDateOnlyIso(startObj),
    endDate,
  };
}

export async function getFinancialReport(
  filter?: z.input<typeof reportFilterSchema>
): Promise<ActionResult<FinancialReportData>> {
  try {
    await requireModule("finance_reports");
    const parsed = reportFilterSchema.safeParse(filter);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const defaults = getDefaultDateRange();
    const startDateStr = parsed.data?.startDate || defaults.startDate;
    const endDateStr = parsed.data?.endDate || defaults.endDate;
    const rangeStart = parseIsoDateOnly(startDateStr);
    const rangeEnd = parseIsoDateOnly(endDateStr);

    // 12-month window for monthly P&L trend
    const todayIso = getDhakaTodayIso();
    const todayDate = parseIsoDateOnly(todayIso);
    const twelveMonthsAgo = new Date(
      Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 11, 1)
    );

    const [pnlTransactions, rangeExpenses, activeInvoices, equityTransactions] =
      await Promise.all([
        prisma.transaction.findMany({
          where: {
            type: { in: ["INCOME", "EXPENSE"] },
            date: { gte: twelveMonthsAgo },
          },
          select: {
            type: true,
            amount: true,
            currency: true,
            date: true,
          },
          orderBy: { date: "asc" },
        }),
        prisma.transaction.findMany({
          where: {
            type: "EXPENSE",
            date: { gte: rangeStart, lte: rangeEnd },
          },
          select: {
            category: true,
            amount: true,
            currency: true,
          },
        }),
        prisma.invoice.findMany({
          where: {
            status: { in: ["SENT", "PARTIAL", "OVERDUE"] },
          },
          select: {
            clientId: true,
            currency: true,
            totalAmount: true,
            paidAmount: true,
            client: { select: { companyName: true } },
          },
        }),
        prisma.transaction.findMany({
          where: {
            type: { in: ["INVESTMENT", "FOUNDER_REPAYMENT"] },
          },
          select: {
            type: true,
            amount: true,
            founderUserId: true,
            founderUser: { select: { name: true, email: true } },
          },
        }),
      ]);

    // 1. Monthly P&L series (BDT primary ledger series)
    const pnlMap = new Map<string, MonthlyPnlPoint>();
    for (const tx of pnlTransactions) {
      if (tx.currency !== "BDT") continue;
      const month = formatDateOnlyIso(tx.date).slice(0, 7);
      const entry = pnlMap.get(month) ?? { month, income: 0, expense: 0, net: 0 };
      const amt = serializeDecimal(tx.amount);
      if (tx.type === "INCOME") entry.income = toMoney(entry.income + amt);
      else entry.expense = toMoney(entry.expense + amt);
      entry.net = toMoney(entry.income - entry.expense);
      pnlMap.set(month, entry);
    }
    const monthlyPnl = Array.from(pnlMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    // 2. Expense Breakdown by category & currency
    const expMap = new Map<string, ExpenseBreakdownRow>();
    let rangeExpenseTotalBDT = 0;
    let rangeExpenseTotalUSD = 0;

    for (const tx of rangeExpenses) {
      const amt = serializeDecimal(tx.amount);
      if (tx.currency === "USD") rangeExpenseTotalUSD = toMoney(rangeExpenseTotalUSD + amt);
      else rangeExpenseTotalBDT = toMoney(rangeExpenseTotalBDT + amt);

      const key = `${tx.category}__${tx.currency}`;
      const existing = expMap.get(key) ?? {
        category: tx.category,
        currency: tx.currency,
        totalAmount: 0,
        count: 0,
      };
      existing.totalAmount = toMoney(existing.totalAmount + amt);
      existing.count += 1;
      expMap.set(key, existing);
    }
    const expenseBreakdown = Array.from(expMap.values()).sort(
      (a, b) => b.totalAmount - a.totalAmount
    );

    // 3. Client Outstanding Dues grouped by clientId + currency
    const dueMap = new Map<string, ClientDueRow>();
    let totalClientDuesBDT = 0;
    let totalClientDuesUSD = 0;

    for (const inv of activeInvoices) {
      const total = serializeDecimal(inv.totalAmount);
      const paid = serializeDecimal(inv.paidAmount);
      const due = toMoney(Math.max(0, total - paid));
      if (due <= 0) continue;

      if (inv.currency === "USD") totalClientDuesUSD = toMoney(totalClientDuesUSD + due);
      else totalClientDuesBDT = toMoney(totalClientDuesBDT + due);

      const key = `${inv.clientId}__${inv.currency}`;
      const current = dueMap.get(key) ?? {
        clientId: inv.clientId,
        companyName: inv.client.companyName,
        currency: inv.currency,
        totalInvoiced: 0,
        totalPaid: 0,
        outstandingDue: 0,
        unpaidInvoicesCount: 0,
      };
      current.totalInvoiced = toMoney(current.totalInvoiced + total);
      current.totalPaid = toMoney(current.totalPaid + paid);
      current.outstandingDue = toMoney(current.outstandingDue + due);
      current.unpaidInvoicesCount += 1;
      dueMap.set(key, current);
    }
    const clientDues = Array.from(dueMap.values()).sort(
      (a, b) => b.outstandingDue - a.outstandingDue
    );

    // 4. Dynamic Founder Equity
    const founderMap = new Map<string, FounderEquityRow>();
    for (const tx of equityTransactions) {
      const key = tx.founderUserId ?? "unassigned";
      const current = founderMap.get(key) ?? {
        founderUserId: tx.founderUserId,
        founderName: tx.founderUser?.name ?? "Unassigned Founder",
        founderEmail: tx.founderUser?.email ?? null,
        totalInvested: 0,
        totalRepaid: 0,
        remainingDue: 0,
      };
      const amt = serializeDecimal(tx.amount);
      if (tx.type === "INVESTMENT") current.totalInvested = toMoney(current.totalInvested + amt);
      else current.totalRepaid = toMoney(current.totalRepaid + amt);
      current.remainingDue = toMoney(current.totalInvested - current.totalRepaid);
      founderMap.set(key, current);
    }
    const founderEquity = Array.from(founderMap.values()).sort(
      (a, b) => b.remainingDue - a.remainingDue
    );

    const totalFounderDueBDT = toMoney(
      founderEquity.reduce((sum, f) => sum + Math.max(0, f.remainingDue), 0)
    );
    const currentMonthKey = todayIso.slice(0, 7);
    const currentMonthEntry =
      pnlMap.get(currentMonthKey) ?? monthlyPnl[monthlyPnl.length - 1] ?? null;

    return ok({
      startDate: startDateStr,
      endDate: endDateStr,
      kpis: {
        totalClientDuesBDT,
        totalClientDuesUSD,
        totalFounderDueBDT,
        currentMonthIncomeBDT: currentMonthEntry?.income ?? 0,
        currentMonthExpenseBDT: currentMonthEntry?.expense ?? 0,
        currentMonthNetBDT: currentMonthEntry?.net ?? 0,
        rangeExpenseTotalBDT,
        rangeExpenseTotalUSD,
      },
      monthlyPnl,
      expenseBreakdown,
      clientDues,
      founderEquity,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to generate financial report");
  }
}
