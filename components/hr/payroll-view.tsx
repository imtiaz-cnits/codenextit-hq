"use client";

import { useState } from "react";
import type { SalarySheetStatus } from "@prisma/client";
import {
  CheckCircle2,
  DollarSign,
  Download,
  Edit,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import {
  deleteSalarySheet,
  generateMonthlyPayroll,
  listSalarySheets,
  type PayrollDashboardPayload,
  type SerializedSalarySheet,
} from "@/app/actions/payroll";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { avatarColor, formatCurrency, formatDate, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  EditPayrollDialog,
  ManualPayslipSheet,
  MarkPaidDialog,
} from "./payroll-edit-dialog";

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

const YEARS = [2024, 2025, 2026, 2027, 2028];

interface PayrollViewProps {
  initialData: PayrollDashboardPayload;
}

function statusBadgeStyle(status: SalarySheetStatus): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
    case "APPROVED":
      return "bg-blue-500/10 text-blue-500 border-blue-500/20";
    default:
      return "bg-slate-500/10 text-slate-500 border-slate-500/20";
  }
}

export function PayrollView({ initialData }: PayrollViewProps) {
  const [data, setData] = useState<PayrollDashboardPayload>(initialData);
  const [month, setMonth] = useState(initialData.month);
  const [year, setYear] = useState(initialData.year);
  const [loadingPeriod, setLoadingPeriod] = useState(false);

  const [generateConfirmOpen, setGenerateConfirmOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SerializedSalarySheet | null>(null);
  const [payTarget, setPayTarget] = useState<SerializedSalarySheet | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedSalarySheet | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function loadPeriod(nextMonth = month, nextYear = year) {
    setLoadingPeriod(true);
    const res = await listSalarySheets({ month: nextMonth, year: nextYear });
    setLoadingPeriod(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }

  async function handleGenerateRun() {
    setGenerating(true);
    const res = await generateMonthlyPayroll({ month, year });
    setGenerating(false);
    setGenerateConfirmOpen(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (res.data.createdCount === 0) {
      toast.info(`All active employees already have salary sheets for ${data.monthKey}.`);
    } else {
      toast.success(
        `Generated ${res.data.createdCount} draft salary sheet(s) for ${data.monthKey}.`
      );
    }
    await loadPeriod(month, year);
  }

  async function handleDownloadPayslip(sheet: SerializedSalarySheet) {
    setDownloadingId(sheet.id);
    try {
      const { downloadPayslipPdf } = await import("@/lib/pdf/payslip");
      await downloadPayslipPdf(sheet);
      toast.success(`Downloaded payslip for ${sheet.employeeName}.`);
    } catch {
      toast.error("Failed to generate payslip PDF.");
    } finally {
      setDownloadingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteSalarySheet(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Draft salary sheet deleted.");
    await loadPeriod(month, year);
  }

  const monthLabel = MONTHS.find((m) => m.value === month)?.label ?? String(month);
  const pendingCount = data.sheets.filter((s) => s.status !== "PAID").length;

  const pager = usePagination(data.sheets, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<DollarSign className="h-5 w-5" />}
        title="Staff Payroll"
        description={
          data.isAdmin
            ? `Generate monthly salary sheets, add allowances/deductions, and process payouts (${monthLabel} ${year}).`
            : `View your monthly salary slips and payment status (${monthLabel} ${year}).`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={String(month)}
              onValueChange={(v) => {
                const nextM = Number(v);
                setMonth(nextM);
                void loadPeriod(nextM, year);
              }}
            >
              <SelectTrigger className="w-36 h-10 rounded-xl bg-background/80 cursor-pointer">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={String(year)}
              onValueChange={(v) => {
                const nextY = Number(v);
                setYear(nextY);
                void loadPeriod(month, nextY);
              }}
            >
              <SelectTrigger className="w-24 h-10 rounded-xl bg-background/80 cursor-pointer">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                {YEARS.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {data.isAdmin && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loadingPeriod}
                  onClick={() => setGenerateConfirmOpen(true)}
                  className="h-10 px-3.5 rounded-xl border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary font-medium cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 mr-1.5" /> Generate Run
                </Button>
                <Button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
                >
                  <Plus className="h-4 w-4 mr-1.5" /> Add Payslip
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* v1 2-Column Hero KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5">
            <CardDescription className="text-xs uppercase tracking-wider">
              Paid this month
            </CardDescription>
            <div className="flex items-end justify-between gap-2 mt-1">
              <p className="text-3xl font-bold">
                {formatCurrency(data.summary.totalPaid, "BDT")}
              </p>
              <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                {data.summary.paidCount} {data.summary.paidCount === 1 ? "payout" : "payouts"}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              Gross: {formatCurrency(data.summary.totalGross, "BDT")} · Net Payable:{" "}
              {formatCurrency(data.summary.totalNetPayable, "BDT")}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5">
            <CardDescription className="text-xs uppercase tracking-wider">
              Pending (draft / approved)
            </CardDescription>
            <div className="flex items-end justify-between gap-2 mt-1">
              <p className="text-3xl font-bold">
                {formatCurrency(data.summary.totalPending, "BDT")}
              </p>
              <Badge variant="secondary" className="bg-muted/50 border">
                {pendingCount} {pendingCount === 1 ? "sheet" : "sheets"}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              Total Deductions:{" "}
              <span className="text-rose-500 font-medium">
                -{formatCurrency(data.summary.totalDeductions, "BDT")}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Salary Sheets List */}
      {loadingPeriod ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading {monthLabel} {year} payroll...
          </CardContent>
        </Card>
      ) : data.sheets.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-16 text-center space-y-2 text-muted-foreground">
            <p className="font-semibold text-foreground">
              No salary sheets for {monthLabel} {year}
            </p>
            <p className="text-sm">
              {data.isAdmin
                ? "Click 'Generate Run' to draft salary sheets for all active team members."
                : "Your salary sheet for this month has not been issued yet."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop Table (v1 Salary Sheets Card) */}
          <Card className="hidden md:block bg-card/60 border-border/60 shadow-sm overflow-hidden">
            <CardHeader>
              <CardTitle className="text-base">Salary Sheets · {data.monthKey}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {data.isAdmin && <TableHead className="pl-6">Employee</TableHead>}
                    <TableHead className={!data.isAdmin ? "pl-6" : undefined}>Base Salary</TableHead>
                    <TableHead>Allowances</TableHead>
                    <TableHead>Deductions</TableHead>
                    <TableHead>Net Payable</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pageItems.map((s) => (
                    <TableRow key={s.id} className="hover:bg-muted/10">
                      {data.isAdmin && (
                        <TableCell className="pl-6">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-8 w-8 shrink-0">
                              {s.employeeAvatarUrl && (
                                <AvatarImage src={s.employeeAvatarUrl} className="object-cover" />
                              )}
                              <AvatarFallback
                                className={cn(
                                  "text-white font-semibold text-xs",
                                  avatarColor(s.employeeName)
                                )}
                              >
                                {initials(s.employeeName)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-semibold text-sm">{s.employeeName}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {s.employeeDesignation ?? s.employeeDepartment}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                      )}
                      <TableCell className={cn("font-mono text-xs", !data.isAdmin && "pl-6")}>
                        {formatCurrency(s.baseSalary, s.currency)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-emerald-500">
                        +{formatCurrency(s.totalAllowances, s.currency)}
                        {s.totalAllowances > 0 && (
                          <span className="text-[9px] text-muted-foreground block">
                            Trans: {s.allowances.transport} | Med: {s.allowances.medical}
                            {s.allowances.bonus > 0 ? ` | Bonus: ${s.allowances.bonus}` : ""}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-rose-500">
                        -{formatCurrency(s.deductions, s.currency)}
                      </TableCell>
                      <TableCell className="font-mono text-sm font-bold">
                        {formatCurrency(s.netPayable, s.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("capitalize text-[10px]", statusBadgeStyle(s.status))}
                        >
                          {s.status.toLowerCase()}
                        </Badge>
                        {s.paidAt && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {formatDate(s.paidAt)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-6 whitespace-nowrap">
                        <div className="flex justify-end gap-1">
                          {data.isAdmin && s.status !== "PAID" && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setPayTarget(s)}
                                className="h-8 text-xs cursor-pointer"
                              >
                                <DollarSign className="h-3.5 w-3.5 mr-1" /> Mark Paid
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setEditTarget(s)}
                                className="h-8 w-8 cursor-pointer"
                                title="Edit adjustments"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeleteTarget(s)}
                                className="h-8 w-8 text-destructive cursor-pointer"
                                title="Delete draft"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant={s.status === "PAID" || !data.isAdmin ? "ghost" : "outline"}
                            disabled={downloadingId === s.id}
                            onClick={() => void handleDownloadPayslip(s)}
                            className="h-8 text-xs cursor-pointer"
                          >
                            {downloadingId === s.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                            ) : (
                              <Download className="h-3.5 w-3.5 mr-1" />
                            )}
                            Slip
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {pager.pageItems.map((s) => (
              <Card key={s.id} className="bg-card/65 border border-border/50">
                <CardContent className="p-4 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-semibold text-sm">{s.employeeName}</div>
                      <div className="text-xs text-muted-foreground">
                        {s.employeeDesignation ?? s.employeeDepartment}
                      </div>
                    </div>
                    <Badge variant="outline" className={`text-[10px] ${statusBadgeStyle(s.status)}`}>
                      {s.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-muted/25 rounded-lg p-2.5">
                    <div>
                      <div className="text-muted-foreground">Gross</div>
                      <div className="font-semibold">{formatCurrency(s.grossSalary, s.currency)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Deduct</div>
                      <div className="font-semibold text-rose-500">
                        -{formatCurrency(s.deductions, s.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Net</div>
                      <div className="font-bold text-primary">
                        {formatCurrency(s.netPayable, s.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {data.isAdmin && s.status !== "PAID" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => setPayTarget(s)}
                          className="flex-1 h-8 text-xs cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Paid
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditTarget(s)}
                          className="h-8 text-xs cursor-pointer"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={downloadingId === s.id}
                      onClick={() => void handleDownloadPayslip(s)}
                      className="h-8 text-xs cursor-pointer"
                    >
                      {downloadingId === s.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                      ) : (
                        <Download className="h-3.5 w-3.5 mr-1" />
                      )}
                      PDF
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        className="mt-3"
      />

      {data.isAdmin && (
        <>
          <ManualPayslipSheet
            open={manualOpen}
            onOpenChange={setManualOpen}
            month={month}
            year={year}
            monthKey={data.monthKey}
            employees={data.activeEmployees}
            onSaved={() => loadPeriod(month, year)}
          />

          <EditPayrollDialog
            sheet={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => loadPeriod(month, year)}
          />

          <MarkPaidDialog
            sheet={payTarget}
            onClose={() => setPayTarget(null)}
            onPaid={() => loadPeriod(month, year)}
          />

          <AlertDialog open={generateConfirmOpen} onOpenChange={setGenerateConfirmOpen}>
            <AlertDialogContent className="p-5 space-y-3">
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Generate Payroll Run for {monthLabel} {year}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Idempotently creates DRAFT salary sheets for all active team members who do not already have a sheet for {data.monthKey}. Existing sheets will not be overwritten.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleGenerateRun}
                  disabled={generating}
                  className="cursor-pointer"
                >
                  {generating && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                  Generate Sheets
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog
            open={Boolean(deleteTarget)}
            onOpenChange={(o) => !o && setDeleteTarget(null)}
          >
            <AlertDialogContent className="p-5 space-y-3">
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Delete {deleteTarget?.employeeName}&apos;s Draft Payslip?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes the unpaid salary sheet for {deleteTarget?.month}.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmDelete}
                  disabled={deleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                >
                  {deleting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                  Delete Sheet
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}
