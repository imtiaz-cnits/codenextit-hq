"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  CreditCard,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  Plus,
  Receipt,
  Server,
  ShieldAlert,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { BdClockWidget } from "../../../components/dashboard/bd-clock-widget";
import {
  DailyAyatWidget,
  DailyHadithWidget,
} from "../../../components/dashboard/daily-ayat-widget";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { PageHeroBanner } from "../../../components/ui/page-banner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import type { DailyInspirationPayload } from "../../../lib/daily-inspiration";
import { formatCurrency, formatDate } from "../../../lib/format";
import { cn } from "../../../lib/utils";

export interface DashboardHolidayGroup {
  baseName: string;
  days: Array<{ date: string; name: string }>;
  firstDate: string;
  lastDate: string;
}

export interface DashboardHolidayRow {
  id: string;
  date: string;
  name: string;
}

export interface DashboardEmployeeItem {
  id: string;
  userId: string | null;
  fullName: string;
  designation: string | null;
  department: string;
  officeStart: string | null;
}

export interface DashboardAttendanceRow {
  id: string;
  employeeId: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
}

export interface DashboardLeaveRow {
  id: string;
  employeeId: string;
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
}

export interface DashboardRenewalItem {
  id: string;
  name: string;
  source: "domain" | "reminder";
  category: string;
  dueDate: string;
  daysLeft: number;
  clientName: string | null;
  cost: number | null;
  currency: string;
}

export interface DashboardInvoiceRow {
  id: string;
  invoiceNumber: string;
  title: string;
  clientName: string;
  currency: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
}

export interface DashboardPendingPaymentRow {
  id: string;
  invoiceNumber: string;
  clientName: string;
  amount: number;
  currency: string;
  method: string;
  source: string;
  trxId: string | null;
  paidAt: string;
  proofFileId: string | null;
}

export interface DashboardMetrics {
  activeClients: number;
  activeServices: number;
  activeLicenses: number;
  alertLicenses: number;
  openInvoicesCount: number;
  overdueInvoicesCount: number;
  openInvoicesOutstandingBdt: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmountBdt: number;
  activeProjects: number;
  myPendingTasksCount: number;
  myTasksDueTodayCount: number;
  upcomingRenewalsCount: number;
  criticalRenewalsCount: number;
}

export interface DashboardViewProps {
  userName: string;
  todayIso: string;
  weekStartIso: string;
  officeStart: string;
  weekendDay: number;
  isSuperAdmin: boolean;
  canViewLeads: boolean;
  canViewFinance: boolean;
  canViewClients: boolean;
  canViewServices: boolean;
  canViewLicenses: boolean;
  canViewRenewals: boolean;
  revenueBDT: number;
  revenueUSD: number;
  metrics: DashboardMetrics;
  employees: DashboardEmployeeItem[];
  currentEmployeeId: string | null;
  weekAttendance: DashboardAttendanceRow[];
  yearLeaves: DashboardLeaveRow[];
  holidays: DashboardHolidayRow[];
  recentInvoices: DashboardInvoiceRow[];
  pendingPayments: DashboardPendingPaymentRow[];
  upcomingRenewals: DashboardRenewalItem[];
  ongoingHoliday: DashboardHolidayGroup | null;
  upcomingHoliday: DashboardHolidayGroup | null;
  daysUntilHoliday: number | null;
  dailyInspiration: DailyInspirationPayload;
}

const DAILY_TARGET_MIN = 8 * 60;
const WEEKLY_TARGET_MIN = 6 * 8 * 60;

function calcWorkedMinutes(clockIn: string | null, clockOut: string | null): number {
  if (!clockIn) return 0;
  const inMs = Date.parse(clockIn);
  const outMs = clockOut ? Date.parse(clockOut) : Date.now();
  if (Number.isNaN(inMs) || Number.isNaN(outMs) || outMs <= inMs) return 0;
  return Math.floor((outMs - inMs) / 60000);
}

function formatHrMin(mins: number): string {
  if (mins < 1) return "0h 0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

function formatHrMinInline(mins: number): string {
  if (mins < 1) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatDhakaTime(iso: string | null, numericHour = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Dhaka",
    hour: numericHour ? "numeric" : "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function calculateLeaveDays(fromIso: string, toIso: string, isHalfDay: boolean): number {
  if (isHalfDay) return 0.5;
  const s = Date.parse(`${fromIso}T00:00:00.000Z`);
  const e = Date.parse(`${toIso}T00:00:00.000Z`);
  return Math.round(Math.abs(e - s) / (1000 * 3600 * 24)) + 1;
}

function addDaysIso(baseIso: string, days: number): string {
  const ms = Date.parse(`${baseIso}T00:00:00.000Z`) + days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().split("T")[0];
}

function getInvoiceBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "PARTIAL":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "SENT":
      return "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function DashboardView({
  userName,
  todayIso,
  weekStartIso,
  officeStart,
  weekendDay,
  isSuperAdmin,
  canViewLeads,
  canViewFinance,
  canViewClients,
  canViewServices,
  canViewLicenses,
  canViewRenewals,
  revenueBDT,
  revenueUSD,
  metrics,
  employees,
  currentEmployeeId,
  weekAttendance,
  yearLeaves,
  holidays,
  recentInvoices,
  pendingPayments,
  upcomingRenewals,
  ongoingHoliday,
  upcomingHoliday,
  daysUntilHoliday,
  dailyInspiration,
}: DashboardViewProps) {
  const router = useRouter();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [isWeeklyPopupOpen, setIsWeeklyPopupOpen] = useState(false);

  const currentEmployee = useMemo(
    () => employees.find((e) => e.id === currentEmployeeId) ?? null,
    [employees, currentEmployeeId]
  );

  const targetEmployee = useMemo(() => {
    if (selectedEmployeeId && isSuperAdmin) {
      return employees.find((e) => e.id === selectedEmployeeId) ?? currentEmployee;
    }
    return currentEmployee;
  }, [selectedEmployeeId, isSuperAdmin, employees, currentEmployee]);

  const todayHoliday = useMemo(
    () => holidays.find((h) => h.date === todayIso) ?? null,
    [holidays, todayIso]
  );
  const isTodayHoliday = Boolean(todayHoliday);
  const isWeeklyOff = new Date(`${todayIso}T00:00:00.000Z`).getUTCDay() === weekendDay;

  const isBeforeOfficeStart = useMemo(() => {
    const [sh, sm] = officeStart.split(":").map(Number);
    const bdParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const nh = Number.parseInt(bdParts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const nm = Number.parseInt(bdParts.find((p) => p.type === "minute")?.value ?? "0", 10);
    return nh * 60 + nm < (sh || 11) * 60 + (sm || 0);
  }, [officeStart]);

  const targetLeaves = useMemo(
    () => (targetEmployee ? yearLeaves.filter((l) => l.employeeId === targetEmployee.id) : []),
    [yearLeaves, targetEmployee]
  );

  const todayAttendance = useMemo(
    () =>
      targetEmployee
        ? weekAttendance.find(
            (a) => a.employeeId === targetEmployee.id && a.date === todayIso
          ) ?? null
        : null,
    [weekAttendance, targetEmployee, todayIso]
  );

  const isOnLeaveToday = useMemo(
    () => targetLeaves.find((l) => todayIso >= l.fromDate && todayIso <= l.toDate) ?? null,
    [targetLeaves, todayIso]
  );

  const { leaveBalance, monthlyBalanceRemaining } = useMemo(() => {
    const currentMonthPrefix = todayIso.slice(0, 7);
    const usedYearly = targetLeaves.reduce(
      (acc, l) => acc + calculateLeaveDays(l.fromDate, l.toDate, l.isHalfDay),
      0
    );
    const usedMonthly = targetLeaves
      .filter((l) => l.fromDate.startsWith(currentMonthPrefix))
      .reduce((acc, l) => acc + calculateLeaveDays(l.fromDate, l.toDate, l.isHalfDay), 0);
    return {
      leaveBalance: Math.max(0, 20 - usedYearly),
      monthlyBalanceRemaining: Math.max(0, 2 - usedMonthly),
    };
  }, [targetLeaves, todayIso]);

  const todayWorkedMin = targetEmployee
    ? calcWorkedMinutes(todayAttendance?.clockIn ?? null, todayAttendance?.clockOut ?? null)
    : 0;

  const todayLeaveCreditMin = isOnLeaveToday
    ? isOnLeaveToday.isHalfDay
      ? Math.round(DAILY_TARGET_MIN / 2)
      : DAILY_TARGET_MIN
    : 0;

  const { weeklyWorkedMin, weeklyLeaveCreditMin, weeklyDaysClocked, weeklyLeaveDays } =
    useMemo(() => {
      if (!targetEmployee) {
        return {
          weeklyWorkedMin: 0,
          weeklyLeaveCreditMin: 0,
          weeklyDaysClocked: 0,
          weeklyLeaveDays: 0,
        };
      }
      const myWeekAtt = weekAttendance.filter(
        (a) =>
          a.employeeId === targetEmployee.id && a.date >= weekStartIso && a.date <= todayIso
      );
      const workedMin = myWeekAtt.reduce(
        (acc, a) => acc + calcWorkedMinutes(a.clockIn, a.clockOut),
        0
      );

      const weekLeaves = targetLeaves.filter(
        (l) => l.fromDate <= todayIso && l.toDate >= weekStartIso
      );
      let leaveCreditMin = 0;
      let leaveDays = 0;
      for (const l of weekLeaves) {
        if (l.isHalfDay) {
          leaveCreditMin += Math.round(DAILY_TARGET_MIN / 2);
          leaveDays += 0.5;
        } else {
          const start = l.fromDate < weekStartIso ? weekStartIso : l.fromDate;
          const end = l.toDate > todayIso ? todayIso : l.toDate;
          let cur = start;
          while (cur <= end) {
            if (new Date(`${cur}T00:00:00.000Z`).getUTCDay() !== weekendDay) {
              leaveCreditMin += DAILY_TARGET_MIN;
              leaveDays += 1;
            }
            cur = addDaysIso(cur, 1);
          }
        }
      }

      return {
        weeklyWorkedMin: workedMin,
        weeklyLeaveCreditMin: leaveCreditMin,
        weeklyDaysClocked: myWeekAtt.length,
        weeklyLeaveDays: leaveDays,
      };
    }, [targetEmployee, weekAttendance, targetLeaves, weekStartIso, todayIso, weekendDay]);

  const weeklyHoursBreakdown = useMemo(() => {
    if (!targetEmployee) return [];
    const rows: Array<{
      date: string;
      dayNameEn: string;
      clockInTime: string;
      clockOutTime: string;
      status: string;
      statusColor: string;
      hoursDisplay: string;
      isLate: boolean;
    }> = [];

    for (let i = 0; i < 6; i += 1) {
      const curDateStr = addDaysIso(weekStartIso, i);
      const curDate = new Date(`${curDateStr}T00:00:00.000Z`);
      const dayNameEn = curDate.toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC",
      });

      const att = weekAttendance.find(
        (a) => a.employeeId === targetEmployee.id && a.date === curDateStr
      );
      const leave = targetLeaves.find(
        (l) => curDateStr >= l.fromDate && curDateStr <= l.toDate
      );
      const holiday = holidays.find((h) => h.date === curDateStr);

      let status = "Absent";
      let statusColor = "text-rose-500 bg-rose-500/10 dark:bg-rose-500/5";
      let hoursDisplay = "0h 0m";
      let clockInTime = "—";
      let clockOutTime = "—";
      let isLate = false;

      if (holiday) {
        status = `Holiday (${holiday.name})`;
        statusColor = "text-blue-500 bg-blue-500/10 dark:bg-blue-500/5";
        hoursDisplay = "8h 0m (Credited)";
      } else if (leave) {
        status = leave.isHalfDay ? "Half Day Leave" : "Approved Leave";
        statusColor = "text-amber-500 bg-amber-500/10 dark:bg-amber-500/5";
        hoursDisplay = leave.isHalfDay ? "4h 0m (Credited)" : "8h 0m (Credited)";
      } else if (att) {
        clockInTime = formatDhakaTime(att.clockIn);
        clockOutTime = formatDhakaTime(att.clockOut);

        if (att.clockIn) {
          const isMgmt =
            targetEmployee.department === "Management" ||
            targetEmployee.designation === "Super Admin";
          if (!isMgmt) {
            const empStart = targetEmployee.officeStart || officeStart;
            const [startH, startM] = empStart.split(":").map(Number);
            const dhaka24 = new Date(att.clockIn).toLocaleTimeString("en-US", {
              timeZone: "Asia/Dhaka",
              hour12: false,
              hour: "2-digit",
              minute: "2-digit",
            });
            const [ciH, ciM] = dhaka24.split(":").map(Number);
            if (ciH * 60 + ciM > (startH || 11) * 60 + (startM || 0) + 15) {
              isLate = true;
            }
          }
        }

        if (att.clockIn && !att.clockOut) {
          status = "Active Now";
          statusColor =
            "text-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/5 font-bold animate-pulse";
        } else {
          status = "Present";
          statusColor = "text-emerald-600 bg-emerald-500/10 dark:bg-emerald-500/5";
        }

        hoursDisplay = formatHrMin(calcWorkedMinutes(att.clockIn, att.clockOut));
      } else if (curDateStr > todayIso) {
        status = "Scheduled";
        statusColor = "text-slate-400 bg-slate-100 dark:bg-slate-800";
        hoursDisplay = "—";
      }

      rows.push({
        date: curDateStr,
        dayNameEn,
        clockInTime,
        clockOutTime,
        status,
        statusColor,
        hoursDisplay,
        isLate,
      });
    }

    return rows;
  }, [targetEmployee, weekStartIso, weekAttendance, targetLeaves, holidays, officeStart, todayIso]);

  const todayTotalMin = todayWorkedMin + todayLeaveCreditMin;
  const weeklyTotalMin = weeklyWorkedMin + weeklyLeaveCreditMin;
  const dailyProgress = Math.min(100, (todayTotalMin / DAILY_TARGET_MIN) * 100);
  const weeklyProgress = Math.min(100, (weeklyTotalMin / WEEKLY_TARGET_MIN) * 100);

  const showBillingPulse =
    (canViewFinance || canViewServices || canViewLicenses) &&
    (metrics.activeServices > 0 ||
      metrics.activeLicenses > 0 ||
      metrics.pendingPaymentsCount > 0 ||
      recentInvoices.length > 0);

  return (
    <div className="space-y-3.5">
      {/* Row 1: Invoice-Theme Hero Banner */}
      <PageHeroBanner
        icon={<LayoutDashboard className="h-5 w-5" />}
        title="Command Center"
        description={`Welcome back, ${userName}. Here's what's happening.`}
        actions={
          <>
            {canViewLeads && (
              <Button
                variant="outline"
                asChild
                className="h-10 px-3.5 rounded-xl border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary font-medium"
              >
                <Link href="/leads">
                  <Plus className="h-4 w-4 mr-1.5" /> New lead
                </Link>
              </Button>
            )}
            {canViewFinance && (
              <Button
                asChild
                className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold"
              >
                <Link href="/finance/invoices">
                  <Receipt className="h-4 w-4 mr-1.5" /> Create invoice
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* Row 2: Compact Command Deck — Live Clock (7 cols) + Staff Hours Panel (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        <div className={cn(currentEmployee || isSuperAdmin ? "xl:col-span-7" : "xl:col-span-12")}>
          <BdClockWidget
            userName={userName}
            ongoingHoliday={ongoingHoliday}
            upcomingHoliday={upcomingHoliday}
            daysUntilHoliday={daysUntilHoliday}
          />
        </div>

        {(currentEmployee || isSuperAdmin) && (
          <div className="xl:col-span-5 flex flex-col gap-3">
            {isSuperAdmin && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/[0.06] via-card/85 to-card/70 px-3.5 py-2 shadow-sm">
                <p className="text-[11px] font-bold text-primary uppercase tracking-wider whitespace-nowrap shrink-0">
                  Inspect Staff Hours
                </p>
                <Select
                  value={selectedEmployeeId || currentEmployee?.id || "me"}
                  onValueChange={(v) =>
                    setSelectedEmployeeId(v === (currentEmployee?.id || "me") ? "" : v)
                  }
                >
                  <SelectTrigger className="w-full max-w-[230px] bg-background/85 border border-border/60 rounded-xl cursor-pointer h-8 text-xs shadow-none">
                    <SelectValue placeholder="Select staff member..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      value={currentEmployee?.id || "me"}
                      className="text-xs cursor-pointer"
                    >
                      Me ({userName})
                    </SelectItem>
                    {employees
                      .filter((e) => e.id !== currentEmployee?.id)
                      .map((e) => (
                        <SelectItem key={e.id} value={e.id} className="text-xs cursor-pointer">
                          {e.fullName} ({e.designation || e.department || "Staff"})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
              <HoursCard
                label="Today's Hours"
                workedMin={todayWorkedMin}
                leaveCreditMin={todayLeaveCreditMin}
                targetMin={DAILY_TARGET_MIN}
                progress={dailyProgress}
                officeRange="11 AM – 7 PM (8h)"
                isActive={Boolean(todayAttendance?.clockIn && !todayAttendance?.clockOut)}
                isOnLeave={Boolean(isOnLeaveToday)}
                isHalfDayLeave={Boolean(isOnLeaveToday?.isHalfDay)}
                subtitle={
                  todayAttendance?.clockIn
                    ? todayAttendance.clockOut
                      ? `${formatDhakaTime(todayAttendance.clockIn, true)} → ${formatDhakaTime(todayAttendance.clockOut, true)}`
                      : `Started ${formatDhakaTime(todayAttendance.clockIn, true)} · still clocked in`
                    : isOnLeaveToday
                      ? isOnLeaveToday.isHalfDay
                        ? "½ day approved leave (4h credited)"
                        : "Full day approved leave (8h credited)"
                      : "Not clocked in yet"
                }
              />

              <HoursCard
                label="This Week's Hours"
                workedMin={weeklyWorkedMin}
                leaveCreditMin={weeklyLeaveCreditMin}
                targetMin={WEEKLY_TARGET_MIN}
                progress={weeklyProgress}
                officeRange="Sat–Thu · 48h target"
                subtitle={`${weeklyDaysClocked} day${weeklyDaysClocked !== 1 ? "s" : ""} clocked${
                  weeklyLeaveDays > 0 ? ` · ${weeklyLeaveDays} on leave` : ""
                } · ${formatHrMin(weeklyWorkedMin)} worked`}
                onClick={() => setIsWeeklyPopupOpen(true)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Unified Invoice-Theme KPI Bento Grid (All KPIs Together Above the Fold) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {isSuperAdmin && (
          <>
            <KpiCard
              label="Monthly Revenue (BDT)"
              value={formatCurrency(revenueBDT, "BDT")}
              delta={
                metrics.openInvoicesCount > 0
                  ? `${metrics.openInvoicesCount} open invoice(s)`
                  : "Collected BDT total"
              }
              icon={TrendingUp}
              accent="success"
              onClick={() => router.push("/finance/transactions")}
            />
            <KpiCard
              label="Monthly Revenue (USD)"
              value={formatCurrency(revenueUSD, "USD")}
              delta="Collected USD total"
              icon={TrendingUp}
              accent="primary"
              onClick={() => router.push("/finance/invoices")}
            />
            {canViewClients && (
              <KpiCard
                label="Active Clients"
                value={String(metrics.activeClients)}
                delta="Total registered"
                icon={Users}
                accent="info"
                onClick={() => router.push("/clients")}
              />
            )}
            {canViewRenewals && (
              <KpiCard
                label="Renewals < 30d"
                value={String(metrics.upcomingRenewalsCount)}
                delta={
                  metrics.upcomingRenewalsCount > 0
                    ? metrics.criticalRenewalsCount > 0
                      ? `${metrics.criticalRenewalsCount} critical (<15d)`
                      : `${metrics.upcomingRenewalsCount} upcoming`
                    : "No upcoming renewals"
                }
                icon={Server}
                accent={
                  metrics.upcomingRenewalsCount > 0
                    ? metrics.criticalRenewalsCount > 0
                      ? "danger"
                      : "warning"
                    : "muted"
                }
                onClick={() => router.push("/domains")}
              />
            )}
          </>
        )}

        <KpiCard
          label="Today's Attendance"
          value={
            isTodayHoliday
              ? "Holiday"
              : isWeeklyOff
                ? "Weekend"
                : isOnLeaveToday
                  ? "On Leave"
                  : todayAttendance
                    ? todayAttendance.clockOut
                      ? "Logged Out"
                      : "Present"
                    : isBeforeOfficeStart
                      ? "Yet to Clock In"
                      : "Absent"
          }
          delta={
            isTodayHoliday
              ? `${ongoingHoliday?.baseName || todayHoliday?.name || "Holiday"}${
                  ongoingHoliday && ongoingHoliday.days.length > 1
                    ? ` · Day ${ongoingHoliday.days.findIndex((d) => d.date === todayIso) + 1}/${ongoingHoliday.days.length}`
                    : ""
                }`
              : isWeeklyOff
                ? "Friday weekly off"
                : isOnLeaveToday
                  ? "Approved Leave"
                  : todayAttendance
                    ? todayAttendance.clockOut
                      ? `Clocked out at ${formatDhakaTime(todayAttendance.clockOut)}`
                      : `Clocked in at ${formatDhakaTime(todayAttendance.clockIn)}`
                    : isBeforeOfficeStart
                      ? `Office starts at ${officeStart}`
                      : "Not yet clocked in"
          }
          icon={isTodayHoliday || isWeeklyOff ? Coffee : Clock}
          accent={
            isTodayHoliday || isWeeklyOff || isOnLeaveToday
              ? "info"
              : todayAttendance
                ? todayAttendance.clockOut
                  ? "warning"
                  : "success"
                : isBeforeOfficeStart
                  ? "info"
                  : "warning"
          }
          onClick={() => router.push("/attendance")}
        />

        {showBillingPulse && canViewServices && (
          <KpiCard
            label="Active Services"
            value={String(metrics.activeServices)}
            delta="Recurring & installment plans"
            icon={CreditCard}
            accent="primary"
            onClick={() => router.push("/billing/services")}
          />
        )}
        {showBillingPulse && canViewLicenses && (
          <KpiCard
            label="Software Licenses"
            value={String(metrics.activeLicenses)}
            delta={
              metrics.alertLicenses > 0
                ? `${metrics.alertLicenses} warning / grace / suspended`
                : "All active instances healthy"
            }
            icon={KeyRound}
            accent={metrics.alertLicenses > 0 ? "danger" : "success"}
            onClick={() => router.push("/billing/licenses")}
          />
        )}
        {showBillingPulse && canViewFinance && (
          <KpiCard
            label="Pending Proofs"
            value={String(metrics.pendingPaymentsCount)}
            delta={
              metrics.pendingPaymentsCount > 0
                ? `${formatCurrency(metrics.pendingPaymentsAmountBdt, "BDT")} awaiting review`
                : "All client proofs verified"
            }
            icon={ShieldAlert}
            accent={metrics.pendingPaymentsCount > 0 ? "warning" : "success"}
            onClick={() => router.push("/finance/invoices")}
          />
        )}

        {!isSuperAdmin && (
          <>
            <KpiCard
              label="My Pending Tasks"
              value={String(metrics.myPendingTasksCount)}
              delta={`${metrics.myTasksDueTodayCount} due today`}
              icon={ListTodo}
              accent="warning"
              onClick={() => router.push("/tasks")}
            />
            <KpiCard
              label="Active Projects"
              value={String(metrics.activeProjects)}
              delta="Assigned to me"
              icon={Briefcase}
              accent="primary"
              onClick={() => router.push("/projects")}
            />
            <KpiCard
              label="Leave Balance"
              value={`${leaveBalance} Days`}
              delta={`${monthlyBalanceRemaining} left this month`}
              icon={CalendarDays}
              accent="info"
              onClick={() => router.push("/leave")}
            />
          </>
        )}
      </div>

      {/* Row 4: Side-by-Side Daily Ayat & Hadith (Compact Dual Bento) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
        <DailyAyatWidget
          verse={dailyInspiration.verse}
          totalVerses={dailyInspiration.totalVerses}
        />
        <DailyHadithWidget
          hadith={dailyInspiration.hadith}
          totalHadiths={dailyInspiration.totalHadiths}
        />
      </div>

      {/* Row 5: Invoice-Styled Recent Invoices & Pending Verifications / Renewals */}
      {showBillingPulse && canViewFinance && (recentInvoices.length > 0 || pendingPayments.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          <Card className="rounded-2xl bg-card/70 border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="py-3 px-5 border-b border-border/50 bg-muted/20 flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Receipt className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-semibold tracking-tight">
                      Recent Invoices
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="rounded-full bg-background/80 border-border/60 text-[10px] font-mono tabular-nums px-2 py-0"
                    >
                      {recentInvoices.length}
                    </Badge>
                  </div>
                  <CardDescription className="text-[11px]">
                    Latest 5 invoices issued across clients
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-8 rounded-lg px-2.5 text-xs border-primary/20 bg-primary/[0.05] text-primary hover:bg-primary/12 hover:text-primary shrink-0"
              >
                <Link href="/finance/invoices">
                  View all <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentInvoices.length === 0 ? (
                <div className="px-6 py-8 text-center text-sm text-muted-foreground">
                  No invoices recorded yet.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/35 hover:bg-muted/35">
                      <TableHead>Invoice</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentInvoices.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell>
                          <span className="inline-flex items-center rounded-lg bg-muted/60 border border-border/50 px-2 py-0.5 font-mono text-[11px] font-semibold">
                            {inv.invoiceNumber}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[160px] truncate text-xs font-medium">
                          {inv.clientName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(inv.dueDate)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                          {formatCurrency(inv.totalAmount, inv.currency)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-full text-[10px] font-semibold px-2.5 py-0.5",
                              getInvoiceBadgeClass(inv.status)
                            )}
                          >
                            {inv.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl bg-card/70 border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="py-3 px-5 border-b border-border/50 bg-muted/20 flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {pendingPayments.length > 0 ? (
                    <ShieldAlert className="h-4 w-4" />
                  ) : (
                    <CalendarClock className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-sm font-semibold tracking-tight">
                    {pendingPayments.length > 0
                      ? "Pending Payment Verifications"
                      : "Upcoming Renewals"}
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    {pendingPayments.length > 0
                      ? "Client payment proofs awaiting admin approval"
                      : "Domains & recurring reminders within 30 days"}
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-8 rounded-lg px-2.5 text-xs border-primary/20 bg-primary/[0.05] text-primary hover:bg-primary/12 hover:text-primary shrink-0"
              >
                <Link href={pendingPayments.length > 0 ? "/finance/invoices" : "/reminders"}>
                  {pendingPayments.length > 0 ? "Review queue" : "View all"}{" "}
                  <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className={pendingPayments.length > 0 ? "p-0" : "p-4 space-y-2"}>
              {pendingPayments.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/35 hover:bg-muted/35">
                      <TableHead>Invoice</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Proof</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingPayments.map((pay) => (
                      <TableRow key={pay.id}>
                        <TableCell>
                          <span className="inline-flex items-center rounded-lg bg-muted/60 border border-border/50 px-2 py-0.5 font-mono text-[11px] font-semibold">
                            {pay.invoiceNumber}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[140px] truncate text-xs font-medium">
                          {pay.clientName}
                        </TableCell>
                        <TableCell className="text-xs">
                          {pay.method.replace(/_/g, " ")}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                          {formatCurrency(pay.amount, pay.currency)}
                        </TableCell>
                        <TableCell className="text-right">
                          {pay.proofFileId ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              asChild
                              className="h-7 px-2 text-xs rounded-lg hover:bg-primary/10 hover:text-primary"
                            >
                              <a
                                href={`/api/files/${pay.proofFileId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                View <ExternalLink className="ml-1 h-3 w-3" />
                              </a>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : upcomingRenewals.length === 0 ? (
                <div className="py-8 flex flex-col items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <span>All payments verified &amp; no urgent renewals due.</span>
                </div>
              ) : (
                upcomingRenewals.slice(0, 5).map((item) => (
                  <div
                    key={`${item.source}-${item.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-background/60 px-3.5 py-2.5 hover:border-primary/25 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {item.clientName ? `${item.clientName} · ` : ""}
                        <span className="capitalize">{item.category}</span> ·{" "}
                        {formatDate(item.dueDate)}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 rounded-full text-[10px] font-mono px-2.5 py-0.5",
                        item.daysLeft < 0
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                          : item.daysLeft <= 15
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                            : "bg-muted text-muted-foreground"
                      )}
                    >
                      <CalendarClock className="mr-1 h-2.5 w-2.5" />
                      {item.daysLeft < 0
                        ? `${Math.abs(item.daysLeft)}d overdue`
                        : item.daysLeft === 0
                          ? "Today"
                          : `in ${item.daysLeft}d`}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Exact v1 Weekly Hours Breakdown Dialog (Saturday - Thursday) */}
      <Dialog open={isWeeklyPopupOpen} onOpenChange={setIsWeeklyPopupOpen}>
        <DialogContent className="max-w-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Weekly Hours Log (Saturday - Thursday)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Daily work hours breakdown for {targetEmployee?.fullName || userName} this week.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 overflow-hidden rounded-xl border border-border/80">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/65 hover:bg-muted/65 border-b border-border/80 text-xs font-bold text-muted-foreground">
                  <TableHead className="p-3">Day &amp; Date</TableHead>
                  <TableHead className="p-3">Clock In</TableHead>
                  <TableHead className="p-3">Clock Out</TableHead>
                  <TableHead className="p-3 text-center">Status</TableHead>
                  <TableHead className="p-3 text-right">Total Hours</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {weeklyHoursBreakdown.map((row) => (
                  <TableRow key={row.date} className="hover:bg-muted/20 transition-colors text-xs">
                    <TableCell className="p-3 font-semibold">
                      <div>{row.dayNameEn}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {formatDate(row.date)}
                      </div>
                    </TableCell>
                    <TableCell className="p-3 font-mono">
                      <div className="flex items-center gap-1.5">
                        <span>{row.clockInTime}</span>
                        {row.isLate && (
                          <span className="text-[9px] font-bold text-rose-500 bg-rose-500/10 dark:bg-rose-500/5 px-1.5 py-0.5 rounded-md">
                            LATE
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="p-3 font-mono">{row.clockOutTime}</TableCell>
                    <TableCell className="p-3 text-center">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold",
                          row.statusColor
                        )}
                      >
                        {row.status}
                      </span>
                    </TableCell>
                    <TableCell className="p-3 text-right font-mono font-semibold">
                      {row.hoursDisplay}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {(() => {
            const isComplete = weeklyProgress >= 100;
            const barClass = isComplete
              ? "from-emerald-500 to-emerald-400"
              : weeklyProgress >= 50
                ? "from-primary/70 to-primary"
                : "from-amber-500 to-amber-400";
            const textClass = isComplete
              ? "text-emerald-600 dark:text-emerald-400"
              : weeklyProgress >= 50
                ? "text-primary"
                : "text-amber-600 dark:text-amber-400";
            const bgBorderClass = isComplete
              ? "bg-emerald-500/10 dark:bg-emerald-400/10 border-emerald-500/20"
              : weeklyProgress >= 50
                ? "bg-primary/10 border-primary/20"
                : "bg-amber-500/10 dark:bg-amber-400/10 border-amber-500/20";
            return (
              <div className="mt-1 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-semibold">
                    Weekly Target Progress
                  </span>
                  <span className={cn("font-mono font-bold", textClass)}>
                    {weeklyProgress >= 100
                      ? "100%"
                      : `${Math.min(99.9, Number(weeklyProgress.toFixed(1)))}%`}
                  </span>
                </div>
                <div className={cn("h-2.5 rounded-full overflow-hidden border", bgBorderClass)}>
                  <div
                    className={cn(
                      "h-full bg-gradient-to-r transition-all duration-500 rounded-full",
                      barClass
                    )}
                    style={{ width: `${weeklyProgress}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className="p-3 bg-primary/[0.03] dark:bg-primary/[0.01] border border-primary/10 rounded-xl grid grid-cols-4 gap-2 text-center text-xs">
            <div>
              <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider mb-0.5">
                Total Worked
              </span>
              <strong className="text-primary font-mono text-sm">
                {formatHrMin(weeklyWorkedMin)}
              </strong>
            </div>
            <div className="border-l border-primary/10">
              <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider mb-0.5">
                Leave Credit
              </span>
              <strong className="text-amber-600 font-mono text-sm">
                {formatHrMin(weeklyLeaveCreditMin)}
              </strong>
            </div>
            <div className="border-l border-primary/10">
              <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider mb-0.5">
                Weekly Target
              </span>
              <strong className="text-slate-600 dark:text-slate-400 font-mono text-sm">
                {formatHrMin(WEEKLY_TARGET_MIN)}
              </strong>
            </div>
            <div className="border-l border-primary/10">
              <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider mb-0.5">
                Grand Total
              </span>
              <strong className="text-foreground font-mono text-sm">
                {formatHrMin(weeklyWorkedMin + weeklyLeaveCreditMin)}
              </strong>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiCard({
  label,
  value,
  delta,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string;
  delta: string;
  icon: LucideIcon;
  accent: "primary" | "success" | "warning" | "info" | "danger" | "muted";
  onClick?: () => void;
}) {
  const cardTone: Record<typeof accent, string> = {
    primary: "border-primary/20 bg-gradient-to-br from-primary/[0.07] via-card/80 to-card/60",
    success: "border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card/80 to-card/60",
    warning: "border-amber-500/30 bg-gradient-to-br from-amber-500/[0.08] via-card/80 to-card/60",
    danger: "border-rose-500/30 bg-gradient-to-br from-rose-500/[0.08] via-card/80 to-card/60",
    info: "border-sky-500/20 bg-gradient-to-br from-sky-500/[0.06] via-card/80 to-card/60",
    muted: "border-border/60 bg-card/65",
  };

  const iconTone: Record<typeof accent, string> = {
    primary: "bg-primary/12 text-primary",
    success: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    warning: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    danger: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    info: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
    muted: "bg-muted text-muted-foreground/75",
  };

  const valueTone: Record<typeof accent, string> = {
    primary: "text-foreground",
    success: "text-emerald-600 dark:text-emerald-400",
    warning: "text-amber-600 dark:text-amber-400",
    danger: "text-rose-600 dark:text-rose-400",
    info: "text-foreground",
    muted: "text-foreground",
  };

  return (
    <Card
      className={cn(
        "group relative overflow-hidden rounded-2xl border shadow-sm transition-all duration-300",
        cardTone[accent],
        onClick && "cursor-pointer hover:shadow-md hover:-translate-y-0.5"
      )}
      onClick={onClick}
    >
      <CardContent className="p-3.5 sm:p-4 flex h-full flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider truncate">
              {label}
            </p>
            <p
              className={cn(
                "text-xl sm:text-[22px] font-bold font-mono tabular-nums tracking-tight leading-snug truncate",
                valueTone[accent]
              )}
            >
              {value}
            </p>
          </div>
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105",
              iconTone[accent]
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground truncate">{delta}</p>
      </CardContent>
    </Card>
  );
}

function HoursCard({
  label,
  workedMin,
  leaveCreditMin = 0,
  targetMin,
  progress,
  subtitle,
  isActive,
  officeRange,
  isOnLeave,
  isHalfDayLeave,
  onClick,
}: {
  label: string;
  workedMin: number;
  leaveCreditMin?: number;
  targetMin: number;
  progress: number;
  subtitle: string;
  isActive?: boolean;
  officeRange?: string;
  isOnLeave?: boolean;
  isHalfDayLeave?: boolean;
  onClick?: () => void;
}) {
  const totalMin = workedMin + leaveCreditMin;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const targetH = Math.floor(targetMin / 60);
  const remainingMin = Math.max(0, targetMin - totalMin);
  const remH = Math.floor(remainingMin / 60);
  const remM = remainingMin % 60;
  const isComplete = totalMin >= targetMin;

  const tone = isComplete
    ? {
        bg: "bg-emerald-500/10 dark:bg-emerald-400/10",
        text: "text-emerald-600 dark:text-emerald-400",
        border: "border-emerald-500/20",
        bar: "from-emerald-500 to-emerald-400",
      }
    : progress >= 50
      ? {
          bg: "bg-primary/10",
          text: "text-primary",
          border: "border-primary/20",
          bar: "from-primary/70 to-primary",
        }
      : {
          bg: "bg-amber-500/10 dark:bg-amber-400/10",
          text: "text-amber-600 dark:text-amber-400",
          border: "border-amber-500/20",
          bar: "from-amber-500 to-amber-400",
        };

  return (
    <Card
      className={cn(
        "rounded-2xl border-border/60 bg-card/75 shadow-sm overflow-hidden transition-all duration-300 h-full",
        onClick &&
          "cursor-pointer hover:shadow-md hover:-translate-y-0.5 hover:border-primary/25"
      )}
      onClick={onClick}
    >
      <CardContent className="p-3.5 flex h-full flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              {label}
              {isActive && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
              )}
            </p>
            {officeRange && (
              <p className="text-[10px] text-muted-foreground/75 truncate mt-0.5">
                {officeRange}
              </p>
            )}
            <p className="text-xl font-bold mt-1.5 font-mono tabular-nums leading-none">
              {h}
              <span className="text-muted-foreground text-sm font-medium">h</span> {m}
              <span className="text-muted-foreground text-sm font-medium">m</span>
            </p>
            {leaveCreditMin > 0 && (
              <p className="text-[9.5px] text-muted-foreground mt-0.5 truncate">
                worked {formatHrMinInline(workedMin)} + leave {formatHrMinInline(leaveCreditMin)}
              </p>
            )}
            <p className="text-[10px] text-muted-foreground mt-1 truncate">
              of {targetH}h target
              {!isComplete && remainingMin > 0 && (
                <span className={cn("ml-1 font-semibold", tone.text)}>
                  · {remH}h {remM}m left
                </span>
              )}
              {isComplete && (
                <span className="ml-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  · met ✓
                </span>
              )}
            </p>
          </div>
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl shrink-0",
              tone.bg,
              tone.text
            )}
          >
            <Clock className="h-4 w-4" />
          </div>
        </div>

        {(isOnLeave || isHalfDayLeave) && (
          <div className="flex flex-wrap gap-1">
            {isHalfDayLeave ? (
              <Badge
                variant="outline"
                className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[9px] font-bold px-2 py-0"
              >
                ½ DAY LEAVE · 4h credited
              </Badge>
            ) : isOnLeave ? (
              <Badge
                variant="outline"
                className="bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20 text-[9px] font-bold px-2 py-0"
              >
                FULL DAY LEAVE · 8h credited
              </Badge>
            ) : null}
          </div>
        )}

        <div className="space-y-1">
          <div className={cn("h-1.5 rounded-full overflow-hidden border", tone.bg, tone.border)}>
            <div
              className={cn("h-full bg-gradient-to-r transition-all duration-500", tone.bar)}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[9.5px] text-muted-foreground gap-1.5">
            <span className="italic truncate flex-1">{subtitle}</span>
            <span className={cn("font-mono font-bold shrink-0", tone.text)}>
              {progress >= 100
                ? "100%"
                : `${Math.min(99.9, Number(progress.toFixed(1)))}%`}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
