import { redirect } from "next/navigation";
import { getFinancialReport } from "@/app/actions/reports";
import { ReportsView } from "@/components/finance/reports-view";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function FinancialReportsPage() {
  try {
    await requireModule("finance_reports");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const reportRes = await getFinancialReport();
  const initialReport = reportRes.ok
    ? reportRes.data
    : {
        startDate: "",
        endDate: "",
        kpis: {
          totalClientDuesBDT: 0,
          totalClientDuesUSD: 0,
          totalFounderDueBDT: 0,
          currentMonthIncomeBDT: 0,
          currentMonthExpenseBDT: 0,
          currentMonthNetBDT: 0,
          rangeExpenseTotalBDT: 0,
          rangeExpenseTotalUSD: 0,
        },
        monthlyPnl: [],
        expenseBreakdown: [],
        clientDues: [],
        founderEquity: [],
      };

  return <ReportsView initialReport={initialReport} />;
}
