"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  DollarSign,
  PieChart as PieChartIcon,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import {
  getFinancialReport,
  type FinancialReportData,
} from "@/app/actions/reports";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";

const CHART_COLORS = [
  "#10b981",
  "#ef4444",
  "#3b82f6",
  "#f59e0b",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f43f5e",
];

interface ReportsViewProps {
  initialReport: FinancialReportData;
}

export function ReportsView({ initialReport }: ReportsViewProps) {
  const [report, setReport] = useState<FinancialReportData>(initialReport);
  const [startDate, setStartDate] = useState(initialReport.startDate);
  const [endDate, setEndDate] = useState(initialReport.endDate);
  const [loading, setLoading] = useState(false);

  async function refreshReport(nextStart = startDate, nextEnd = endDate) {
    if (!nextStart || !nextEnd) {
      toast.error("Please select both start and end dates.");
      return;
    }
    setLoading(true);
    const res = await getFinancialReport({ startDate: nextStart, endDate: nextEnd });
    setLoading(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setReport(res.data);
  }

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<BarChart3 className="h-5 w-5" />}
        title="Financial Reports"
        description="Real-time P&L analytics, category spend, outstanding client dues, and founder equity."
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="w-full sm:w-[205px] shrink-0">
              <FlatDatePicker date={startDate} onChange={setStartDate} placeholder="From date" />
            </div>
            <div className="w-full sm:w-[205px] shrink-0">
              <FlatDatePicker date={endDate} onChange={setEndDate} placeholder="To date" />
            </div>
            <Button
              type="button"
              onClick={() => void refreshReport(startDate, endDate)}
              disabled={loading}
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 h-10 px-4 rounded-xl font-semibold cursor-pointer shrink-0"
            >
              <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Apply Range
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Client Outstanding Dues
              </p>
              <p className="text-2xl font-bold text-rose-500">
                {formatCurrency(report.kpis.totalClientDuesBDT, "BDT")}
              </p>
              {report.kpis.totalClientDuesUSD > 0 ? (
                <p className="text-xs text-muted-foreground">
                  +{formatCurrency(report.kpis.totalClientDuesUSD, "USD")} USD
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Unpaid / partial invoices</p>
              )}
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center border border-rose-500/20">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Founder Equity Due
              </p>
              <p className="text-2xl font-bold text-amber-500">
                {formatCurrency(report.kpis.totalFounderDueBDT, "BDT")}
              </p>
              <p className="text-xs text-muted-foreground">
                Across {report.founderEquity.length} founder account
                {report.founderEquity.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Latest Month Revenue
              </p>
              <p className="text-2xl font-bold text-emerald-500">
                {formatCurrency(report.kpis.currentMonthIncomeBDT, "BDT")}
              </p>
              <p className="text-xs text-muted-foreground">
                Expense: {formatCurrency(report.kpis.currentMonthExpenseBDT, "BDT")}
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Latest Month Net P&amp;L
              </p>
              <p
                className={`text-2xl font-bold ${
                  report.kpis.currentMonthNetBDT >= 0 ? "text-emerald-500" : "text-rose-500"
                }`}
              >
                {formatCurrency(report.kpis.currentMonthNetBDT, "BDT")}
              </p>
              <p className="text-xs text-muted-foreground">Revenue minus operating spend</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row (v1 Gradient AreaChart + Donut PieChart) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 bg-card/75 border-primary/12 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-bold">Income vs Operating Expenses</CardTitle>
            <CardDescription>Monthly cashflow trends over the last 12 months (BDT)</CardDescription>
          </CardHeader>
          <CardContent className="h-[340px]">
            {report.monthlyPnl.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground italic">
                No monthly data recorded yet. Record transactions to view trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={report.monthlyPnl}
                  margin={{ top: 10, right: 10, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis dataKey="month" className="text-[10px] fill-muted-foreground" />
                  <YAxis className="text-[10px] fill-muted-foreground" />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0), "BDT")}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expense"
                    stroke="#ef4444"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expenseGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Expenses by Category</CardTitle>
            <CardDescription>
              {report.startDate} to {report.endDate} ({formatCurrency(report.kpis.rangeExpenseTotalBDT, "BDT")})
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-3">
            {report.expenseBreakdown.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground py-12">
                No expenses recorded in this date range.
              </div>
            ) : (
              <>
                <div className="h-[190px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.expenseBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={3}
                        dataKey="totalAmount"
                        nameKey="category"
                      >
                        {report.expenseBreakdown.map((item, idx) => (
                          <Cell
                            key={`${item.category}-${item.currency}`}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0), "BDT")} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1.5 text-xs pr-1">
                  {report.expenseBreakdown.map((item, idx) => (
                    <div
                      key={`${item.category}-${item.currency}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="capitalize truncate text-muted-foreground">
                          {item.category.replace(/_/g, " ")}
                        </span>
                      </div>
                      <span className="font-semibold shrink-0">
                        {formatCurrency(item.totalAmount, item.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detailed Tabular Reports */}
      <Tabs defaultValue="dues" className="space-y-4">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[650px] md:grid-cols-3 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
            <TabsTrigger
              value="dues"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <AlertTriangle className="h-4 w-4" /> Client Dues ({report.clientDues.length})
            </TabsTrigger>
            <TabsTrigger
              value="expenses"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <PieChartIcon className="h-4 w-4" /> Expense Categories ({report.expenseBreakdown.length})
            </TabsTrigger>
            <TabsTrigger
              value="founders"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <BarChart3 className="h-4 w-4" /> Founder Equity ({report.founderEquity.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="dues" className="outline-none space-y-3">
          {report.clientDues.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                All clients are currently caught up with zero outstanding invoice dues.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
                <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between gap-2 bg-muted/10">
                  <div>
                    <CardTitle className="text-base font-bold">Client Outstanding Dues</CardTitle>
                    <CardDescription className="text-xs">
                      Clients with unpaid invoices and pending balances.
                    </CardDescription>
                  </div>
                  <Badge className="bg-rose-500/10 text-rose-500 border-rose-500/20 font-mono">
                    Total Dues: {formatCurrency(report.kpis.totalClientDuesBDT, "BDT")}
                  </Badge>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/20">
                    <TableRow>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Client Company Name
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Open Invoices
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Total Invoiced
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Total Paid
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-bold uppercase tracking-wider text-rose-500">
                        Outstanding Due
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.clientDues.map((c) => (
                      <TableRow key={`${c.clientId}-${c.currency}`}>
                        <TableCell className="font-semibold">{c.companyName}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{c.unpaidInvoicesCount}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(c.totalInvoiced, c.currency)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-500">
                          {formatCurrency(c.totalPaid, c.currency)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-rose-500">
                          {formatCurrency(c.outstandingDue, c.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              <div className="md:hidden space-y-3">
                {report.clientDues.map((c) => (
                  <Card
                    key={`${c.clientId}-${c.currency}`}
                    className="bg-card/75 border border-primary/12"
                  >
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-sm">{c.companyName}</span>
                        <span className="font-bold text-rose-500 text-sm">
                          {formatCurrency(c.outstandingDue, c.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Invoiced: {formatCurrency(c.totalInvoiced, c.currency)}</span>
                        <span>Paid: {formatCurrency(c.totalPaid, c.currency)}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="expenses" className="outline-none space-y-3">
          {report.expenseBreakdown.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No expenses recorded in this date range.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Entries</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead className="text-right">Total Spend</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.expenseBreakdown.map((row) => (
                      <TableRow key={`${row.category}-${row.currency}`}>
                        <TableCell className="capitalize font-medium">
                          {row.category.replace(/_/g, " ")}
                        </TableCell>
                        <TableCell>{row.count}</TableCell>
                        <TableCell>{row.currency}</TableCell>
                        <TableCell className="text-right font-semibold text-rose-500">
                          {formatCurrency(row.totalAmount, row.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              <div className="md:hidden space-y-3">
                {report.expenseBreakdown.map((row) => (
                  <Card
                    key={`${row.category}-${row.currency}`}
                    className="bg-card/75 border border-primary/12"
                  >
                    <CardContent className="p-4 flex justify-between items-center">
                      <div>
                        <div className="capitalize font-semibold text-sm">
                          {row.category.replace(/_/g, " ")}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {row.count} entr{row.count === 1 ? "y" : "ies"}
                        </div>
                      </div>
                      <span className="font-bold text-rose-500 text-sm">
                        {formatCurrency(row.totalAmount, row.currency)}
                      </span>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="founders" className="outline-none space-y-3">
          {report.founderEquity.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No founder investment or repayment entries recorded yet.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Founder</TableHead>
                      <TableHead className="text-right">Total Invested</TableHead>
                      <TableHead className="text-right">Total Repaid</TableHead>
                      <TableHead className="text-right">Remaining Due</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.founderEquity.map((f) => (
                      <TableRow key={f.founderUserId ?? f.founderName}>
                        <TableCell>
                          <div className="font-semibold">{f.founderName}</div>
                          {f.founderEmail && (
                            <div className="text-xs text-muted-foreground">{f.founderEmail}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(f.totalInvested, "BDT")}
                        </TableCell>
                        <TableCell className="text-right text-emerald-500">
                          {formatCurrency(f.totalRepaid, "BDT")}
                        </TableCell>
                        <TableCell className="text-right font-bold text-amber-500">
                          {formatCurrency(f.remainingDue, "BDT")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
              <div className="md:hidden space-y-3">
                {report.founderEquity.map((f) => (
                  <Card
                    key={f.founderUserId ?? f.founderName}
                    className="bg-card/75 border border-primary/12"
                  >
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-sm">{f.founderName}</span>
                        <span className="font-bold text-amber-500 text-sm">
                          {formatCurrency(f.remainingDue, "BDT")}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Invested: {formatCurrency(f.totalInvested, "BDT")}</span>
                        <span>Repaid: {formatCurrency(f.totalRepaid, "BDT")}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
