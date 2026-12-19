import { redirect } from "next/navigation";
import { listTransactions } from "@/app/actions/transactions";
import { TransactionsView } from "@/components/finance/transactions-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  try {
    await requireModule("finance_transactions");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [ledgerRes, clients, invoices, employees, founders] = await Promise.all([
    listTransactions(),
    prisma.client.findMany({
      where: { status: { not: "archived" } },
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true },
    }),
    prisma.invoice.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, invoiceNumber: true, title: true, clientId: true },
    }),
    prisma.employee.findMany({
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        userRoles: { some: { role: { slug: { not: "client" } } } },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);

  const initialData = ledgerRes.ok
    ? ledgerRes.data
    : {
        transactions: [],
        summary: {
          incomeBDT: 0,
          incomeUSD: 0,
          expenseBDT: 0,
          expenseUSD: 0,
          netBDT: 0,
          netUSD: 0,
        },
        founderEquity: [],
      };

  return (
    <TransactionsView
      initialData={initialData}
      clients={clients}
      invoices={invoices}
      employees={employees}
      founders={founders}
    />
  );
}
