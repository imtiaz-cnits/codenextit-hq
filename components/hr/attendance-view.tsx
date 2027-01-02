"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock,
  Coffee,
  FileSpreadsheet,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import {
  adminDeleteAttendanceLog,
  clockIn,
  clockOut,
  deleteHoliday,
  getAttendanceDashboard,
  reviewLatePermission,
  type AttendanceDashboardPayload,
  type SerializedAttendanceLog,
  type SerializedHoliday,
  type SerializedRosterItem,
} from "@/app/actions/attendance";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { avatarColor, formatDate, formatTime, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AddHolidayDialog,
  LatePermissionDialog,
  ManualAttendanceDialog,
} from "./attendance-admin-dialogs";
import { HolidayCalendarCard } from "./attendance-holiday-calendar";
import { AttendanceReportsTab } from "./attendance-reports-tab";

interface AttendanceViewProps {
  initialData: AttendanceDashboardPayload;
}

function getDhakaClockText(ms: number): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(ms));
}

function isBeforeDhakaTime(ms: number, hhmm: string): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const curH = Number.parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const curM = Number.parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
  const [sh, sm] = hhmm.split(":").map((n) => Number.parseInt(n, 10) || 0);
  return curH * 60 + curM < sh * 60 + sm;
}

function renderRosterStatusPills(
  item: SerializedRosterItem,
  isNonWorkingDay: boolean,
  overrideHoliday: boolean,
  beforeOfficeStart: boolean
) {
  const isHalfDay = item.leaveType === "HALF_DAY";
  const hasClockedIn = Boolean(item.log?.clockIn);
  const hasClockedOut = Boolean(item.log?.clockOut);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        {hasClockedIn && !hasClockedOut && (
          <Badge className="bg-green-500/10 text-green-600 border-green-500/20 px-2 py-0.5 text-[10px]">
            Working
          </Badge>
        )}
        {hasClockedIn && hasClockedOut && (
          <Badge variant="secondary" className="px-2 py-0.5 text-[10px]">
            Done
          </Badge>
        )}
        {!hasClockedIn && item.leaveType === "FULL_DAY" && (
          <Badge
            variant="outline"
            className="bg-orange-500/10 text-orange-600 border-orange-500/20 px-2 py-0.5 text-[10px]"
          >
            On Leave
          </Badge>
        )}
        {!hasClockedIn && item.leaveType !== "FULL_DAY" && isNonWorkingDay && !overrideHoliday && (
          <Badge
            variant="outline"
            className="bg-blue-500/10 text-blue-600 border-blue-500/20 px-2 py-0.5 text-[10px]"
          >
            Holiday
          </Badge>
        )}
        {!hasClockedIn &&
          item.leaveType === "NONE" &&
          (!isNonWorkingDay || overrideHoliday) &&
          (beforeOfficeStart ? (
            <Badge
              variant="outline"
              className="bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20 px-2 py-0.5 text-[10px]"
            >
              Yet to Clock In
            </Badge>
          ) : (
            <Badge
              variant="destructive"
              className="bg-red-500/10 text-red-600 border-red-500/20 px-2 py-0.5 text-[10px]"
            >
              Absent
            </Badge>
          ))}
        {isHalfDay && (
          <Badge
            variant="outline"
            className="bg-amber-500/10 text-amber-600 border-amber-500/20 px-2 py-0.5 text-[10px]"
          >
            ½ Day Leave
          </Badge>
        )}
        {hasClockedIn && !isHalfDay && item.log?.hasLatePermission && !item.log.isLate && (
          <Badge
            variant="outline"
            className="bg-blue-500/10 text-blue-600 border-blue-500/20 px-2 py-0.5 text-[10px]"
          >
            Permitted Late
          </Badge>
        )}
        {hasClockedIn && !isHalfDay && item.log?.isLate && (
          <Badge
            variant="destructive"
            className="bg-red-500/10 text-red-600 border-red-500/20 px-2 py-0.5 text-[10px] animate-pulse"
          >
            Late
          </Badge>
        )}
      </div>
      {isHalfDay && item.leaveLabel && (
        <span className="text-[10px] text-amber-600 dark:text-amber-400 italic">
          {item.leaveLabel}
        </span>
      )}
    </div>
  );
}

export function AttendanceView({ initialData }: AttendanceViewProps) {
  const [data, setData] = useState<AttendanceDashboardPayload>(initialData);
  const [loadingRange, setLoadingRange] = useState(false);
  const [punchingEmpId, setPunchingEmpId] = useState<string | null>(null);
  const [overrideHoliday, setOverrideHoliday] = useState(false);
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Dialog states
  const [manualOpen, setManualOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<SerializedAttendanceLog | null>(null);
  const [latePermOpen, setLatePermOpen] = useState(false);
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [deleteLogTarget, setDeleteLogTarget] = useState<SerializedAttendanceLog | null>(null);
  const [deleteHolidayTarget, setDeleteHolidayTarget] = useState<SerializedHoliday | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  async function refreshDashboard(
    nextStart = data.rangeStart,
    nextEnd = data.rangeEnd,
    empId?: string
  ) {
    setLoadingRange(true);
    const res = await getAttendanceDashboard({
      rangeStart: nextStart,
      rangeEnd: nextEnd,
      employeeId: empId,
    });
    setLoadingRange(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }

  async function handleClockIn(employeeId?: string) {
    const key = employeeId ?? myRoster?.employee.id ?? "__self";
    setPunchingEmpId(key);
    const res = await clockIn({ employeeId, overrideHoliday });
    setPunchingEmpId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.data.isLate ? "Clocked in (marked late — BD Time)." : "Clocked in on time!");
    await refreshDashboard();
  }

  async function handleClockOut(employeeId?: string) {
    const key = employeeId ?? myRoster?.employee.id ?? "__self";
    setPunchingEmpId(key);
    const res = await clockOut(employeeId ? { employeeId } : undefined);
    setPunchingEmpId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Clocked out successfully. Have a great evening!");
    await refreshDashboard();
  }

  async function handleReviewLatePerm(id: string, decision: "approve" | "reject") {
    const res = await reviewLatePermission(id, decision);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      decision === "approve" ? "Late permission approved." : "Late permission rejected."
    );
    await refreshDashboard();
  }

  async function confirmDeleteLog() {
    if (!deleteLogTarget) return;
    const res = await adminDeleteAttendanceLog(deleteLogTarget.id);
    setDeleteLogTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Attendance log deleted.");
    await refreshDashboard();
  }

  async function confirmDeleteHoliday() {
    if (!deleteHolidayTarget) return;
    const res = await deleteHoliday(deleteHolidayTarget.id);
    setDeleteHolidayTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Holiday removed.");
    await refreshDashboard();
  }

  const myRoster = data.myTodayRoster;
  const myLog = myRoster?.log ?? null;
  const punchingSelf = Boolean(myRoster && punchingEmpId === myRoster.employee.id);
  const cooldownRemainingMin =
    myLog?.clockIn && !myLog.clockOut
      ? Math.max(0, Math.ceil((new Date(myLog.clockIn).getTime() + 30 * 60000 - nowMs) / 60000))
      : 0;
  const isNonWorkingDay = Boolean(data.todayHoliday || data.isWeekendToday);
  const holidayLabel = data.todayHoliday?.name ?? "Weekly Holiday";
  const canClockIn =
    Boolean(myRoster) &&
    !myLog?.clockIn &&
    myRoster?.leaveType !== "FULL_DAY" &&
    (!isNonWorkingDay || overrideHoliday);
  const beforeOfficeStart = isBeforeDhakaTime(nowMs, data.officeSettings.officeStart);

  const presentCount = data.roster.filter(
    (r) => r.status === "PRESENT" || r.status === "LATE" || r.status === "CLOCKED_OUT"
  ).length;
  const lateTodayCount = data.roster.filter((r) => r.log?.isLate).length;
  const leaveTodayCount = data.roster.filter((r) => r.leaveType !== "NONE").length;

  const todayDisplay = useMemo(() => {
    const [y, m, d] = data.today.split("-").map((n) => Number.parseInt(n, 10));
    const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
    return dt.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "Asia/Dhaka",
    });
  }, [data.today]);

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Clock className="h-5 w-5" />}
        title="Attendance Management"
        description={`Monitor and report employee presence · Asia/Dhaka (${data.officeSettings.officeStart} – ${data.officeSettings.officeEnd})`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLatePermOpen(true)}
              className="h-10 px-3.5 rounded-xl border-blue-500/30 bg-blue-500/[0.06] text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 font-medium cursor-pointer"
            >
              <Timer className="h-4 w-4 mr-1.5" />
              {data.isAdmin ? "Late Permission" : "Request Late Permission"}
            </Button>
            {data.isAdmin && (
              <Button
                type="button"
                onClick={() => {
                  setEditingLog(null);
                  setManualOpen(true);
                }}
                className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4 mr-1.5" /> Manual Entry
              </Button>
            )}
          </>
        }
      />

      {/* Self Clock-In / Clock-Out Gradient Hero Card */}
      {myRoster && (
        <Card
          className={cn(
            "border shadow-md transition-all",
            myLog?.clockIn && !myLog?.clockOut
              ? "cnit-clocked-in-purple"
              : "bg-gradient-to-br from-background via-card/70 to-primary/5 border-border/60"
          )}
        >
          <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-base">{todayDisplay}</span>
                <Badge
                  variant="outline"
                  className="font-mono text-[11px] bg-background/60 border-border/60"
                >
                  <Clock className="h-3 w-3 mr-1 text-primary" />
                  {getDhakaClockText(nowMs)} BD
                </Badge>
                {isNonWorkingDay && !overrideHoliday && (
                  <Badge variant="destructive" className="animate-pulse flex items-center gap-1">
                    <Coffee className="h-3 w-3" /> {holidayLabel}
                  </Badge>
                )}
                {myRoster.leaveType === "HALF_DAY" && (
                  <Badge
                    variant="outline"
                    className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-xs"
                  >
                    {myRoster.leaveLabel} · Clock-in Allowed
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {myLog?.clockIn
                  ? `Clocked in at ${formatTime(myLog.clockIn)}${myLog.clockOut ? ` · Clocked out at ${formatTime(myLog.clockOut)}` : " · Active work shift"}`
                  : myRoster.leaveType === "FULL_DAY"
                    ? "You have an approved full-day leave today."
                    : isNonWorkingDay && !overrideHoliday
                      ? `${holidayLabel} — enable holiday override if working today.`
                      : "Ready to start your workday."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isNonWorkingDay && !myLog?.clockIn && myRoster.leaveType !== "FULL_DAY" && (
                <div className="flex items-center gap-2.5 px-3 py-1.5 bg-background/60 rounded-lg border">
                  <span className="text-xs font-medium">Work on holiday?</span>
                  <Button
                    type="button"
                    variant={overrideHoliday ? "default" : "outline"}
                    size="sm"
                    className="h-7 px-3 rounded-md transition-all cursor-pointer"
                    onClick={() => setOverrideHoliday((prev) => !prev)}
                  >
                    {overrideHoliday ? "Enabled" : "Off"}
                  </Button>
                </div>
              )}

              {!myLog?.clockIn ? (
                <Button
                  type="button"
                  disabled={!canClockIn || punchingSelf}
                  onClick={() => void handleClockIn(myRoster?.employee.id)}
                  className="font-bold shadow-sm cursor-pointer"
                >
                  {punchingSelf ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <LogIn className="h-4 w-4 mr-1.5" />
                  )}
                  Clock In
                </Button>
              ) : !myLog.clockOut ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={punchingSelf || cooldownRemainingMin > 0}
                  onClick={() => void handleClockOut(myRoster?.employee.id)}
                  className="border-primary text-primary hover:bg-primary/5 font-bold cursor-pointer"
                >
                  {punchingSelf ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : cooldownRemainingMin > 0 ? (
                    <Lock className="h-4 w-4 mr-1.5 shrink-0 animate-pulse text-amber-500" />
                  ) : (
                    <LogOut className="h-4 w-4 mr-1.5" />
                  )}
                  {cooldownRemainingMin > 0
                    ? `Locked (${cooldownRemainingMin}m)`
                    : "Clock Out"}
                </Button>
              ) : (
                <Badge
                  variant="outline"
                  className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 py-1.5 px-3 font-semibold"
                >
                  Shift Completed
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold">
              Present Today
            </div>
            <div className="text-2xl font-bold mt-1 text-emerald-500">
              {presentCount} / {data.roster.length}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold">
              Late Today
            </div>
            <div className="text-2xl font-bold mt-1 text-rose-500">{lateTodayCount}</div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold">
              On Leave Today
            </div>
            <div className="text-2xl font-bold mt-1 text-amber-500">{leaveTodayCount}</div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold">
              Holidays Scheduled
            </div>
            <div className="text-2xl font-bold mt-1">{data.holidays.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Main Responsive Tabs */}
      <Tabs defaultValue="roster" className="space-y-5">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[750px] md:grid-cols-4 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
            <TabsTrigger
              value="roster"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <Clock className="h-4 w-4" /> Today&apos;s Roster
            </TabsTrigger>
            <TabsTrigger
              value="reports"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <FileSpreadsheet className="h-4 w-4" /> Reports
            </TabsTrigger>
            <TabsTrigger
              value="late_permissions"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <Timer className="h-4 w-4" /> Late Permissions ({data.latePermissions.length})
            </TabsTrigger>
            <TabsTrigger
              value="holidays"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <CalendarDays className="h-4 w-4" /> Holidays ({data.holidays.length})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Today's Roster (v1 Real-time Status Card) */}
        <TabsContent value="roster" className="outline-none space-y-4">
          <Card className="bg-gradient-to-br from-background to-muted/20 border-border/50 shadow-md overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-bold">
                  {data.isAdmin ? "Real-time Status" : "My Attendance Status"}
                </CardTitle>
                <CardDescription className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="whitespace-nowrap">{todayDisplay}</span>
                  {isNonWorkingDay && !overrideHoliday && (
                    <Badge variant="destructive" className="animate-pulse flex items-center gap-1">
                      <Coffee className="h-3 w-3" /> {holidayLabel}
                    </Badge>
                  )}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ViewModeToggle value={viewMode} onChange={setViewMode} />
                {isNonWorkingDay && (
                  <div className="flex items-center justify-between w-full sm:w-auto gap-3 p-2 bg-background/50 rounded-lg border">
                    <span className="text-xs font-medium">Work on holiday?</span>
                    <Button
                      type="button"
                      variant={overrideHoliday ? "default" : "outline"}
                      size="sm"
                      className="h-7 px-3 rounded-md transition-all cursor-pointer"
                      onClick={() => setOverrideHoliday((prev) => !prev)}
                    >
                      {overrideHoliday ? "Enabled" : "Off"}
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-2 sm:px-6 sm:pb-6 sm:pt-0">
              {/* Desktop View */}
              <div
                className={
                  viewMode === "list"
                    ? "hidden md:block rounded-xl border overflow-hidden"
                    : "hidden"
                }
              >
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow>
                      <TableHead className="font-bold">Employee</TableHead>
                      <TableHead className="font-bold">Department</TableHead>
                      <TableHead className="font-bold">Clock in</TableHead>
                      <TableHead className="font-bold">Clock out</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                      <TableHead className="text-right font-bold">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.roster.map((item) => {
                      const isSelf = myRoster?.employee.id === item.employee.id;
                      const canManageRow = isSelf || data.isAdmin;
                      const rowPunching = punchingEmpId === item.employee.id;
                      const rowCooldownMin =
                        item.log?.clockIn && !item.log.clockOut
                          ? Math.max(
                              0,
                              Math.ceil(
                                (new Date(item.log.clockIn).getTime() + 30 * 60000 - nowMs) / 60000
                              )
                            )
                          : 0;
                      const empStart = item.employee.officeStart ?? data.officeSettings.officeStart;
                      const empBeforeStart = isBeforeDhakaTime(nowMs, empStart);
                      const isClockedInActive = Boolean(item.log?.clockIn && !item.log?.clockOut);
                      return (
                        <TableRow
                          key={item.employee.id}
                          className={cn(
                            "hover:bg-muted/10 transition-colors",
                            isClockedInActive && "cnit-clocked-in-purple-row"
                          )}
                        >
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-9 w-9 border-2 border-background shadow-sm">
                                {item.employee.avatarUrl && (
                                  <AvatarImage
                                    src={item.employee.avatarUrl}
                                    className="object-cover"
                                  />
                                )}
                                <AvatarFallback
                                  className={cn(
                                    "text-white font-bold",
                                    avatarColor(item.employee.fullName)
                                  )}
                                >
                                  {initials(item.employee.fullName)}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <div className="font-semibold text-sm">
                                  {item.employee.fullName}
                                </div>
                                <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                                  {item.employee.designation ?? "Team Member"}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-medium">
                              {item.employee.department}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold">
                            {item.log?.clockIn ? formatTime(item.log.clockIn) : "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold">
                            {item.log?.clockOut ? formatTime(item.log.clockOut) : "—"}
                          </TableCell>
                          <TableCell>
                            {renderRosterStatusPills(
                              item,
                              isNonWorkingDay,
                              overrideHoliday,
                              empBeforeStart
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {canManageRow ? (
                              !item.log?.clockIn && item.leaveType === "FULL_DAY" ? (
                                <Badge variant="outline" className="bg-muted/50 border-dashed">
                                  On Leave
                                </Badge>
                              ) : !item.log?.clockIn && isNonWorkingDay && !overrideHoliday ? (
                                <Badge variant="outline" className="bg-muted/50 border-dashed">
                                  Holiday
                                </Badge>
                              ) : !item.log?.clockIn ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={rowPunching}
                                  onClick={() => void handleClockIn(item.employee.id)}
                                  className="h-8 text-xs font-bold bg-primary hover:bg-primary/90 shadow-sm cursor-pointer"
                                >
                                  {rowPunching ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                                  ) : (
                                    <LogIn className="h-3.5 w-3.5 mr-1" />
                                  )}
                                  Clock in
                                </Button>
                              ) : !item.log.clockOut ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={rowPunching || rowCooldownMin > 0}
                                  onClick={() => void handleClockOut(item.employee.id)}
                                  className="h-8 text-xs font-bold border-primary text-primary hover:bg-primary/5 cursor-pointer"
                                >
                                  {rowPunching ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                                  ) : rowCooldownMin > 0 ? (
                                    <>
                                      <Lock className="h-3 w-3 mr-1 animate-pulse text-amber-500" />
                                      Locked ({rowCooldownMin}m)
                                    </>
                                  ) : (
                                    <>
                                      <LogOut className="h-3.5 w-3.5 mr-1" /> Clock out
                                    </>
                                  )}
                                </Button>
                              ) : (
                                <span className="text-[10px] font-bold text-muted-foreground bg-muted/30 px-2 py-1 rounded">
                                  COMPLETED
                                </span>
                              )
                            ) : (
                              <span className="text-xs font-mono text-muted-foreground">
                                {empStart} –{" "}
                                {item.employee.officeEnd ?? data.officeSettings.officeEnd}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Roster Cards / Desktop Card Grid */}
              <div
                className={
                  viewMode === "card"
                    ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 p-1"
                    : "grid grid-cols-1 gap-3 md:hidden p-1"
                }
              >
                {data.roster.map((item) => {
                  const isSelf = myRoster?.employee.id === item.employee.id;
                  const canManageRow = isSelf || data.isAdmin;
                  const rowPunching = punchingEmpId === item.employee.id;
                  const rowCooldownMin =
                    item.log?.clockIn && !item.log.clockOut
                      ? Math.max(
                          0,
                          Math.ceil(
                            (new Date(item.log.clockIn).getTime() + 30 * 60000 - nowMs) / 60000
                          )
                        )
                      : 0;
                  const empStart = item.employee.officeStart ?? data.officeSettings.officeStart;
                  const empBeforeStart = isBeforeDhakaTime(nowMs, empStart);
                  const isClockedInActive = Boolean(item.log?.clockIn && !item.log?.clockOut);
                  return (
                    <div
                      key={item.employee.id}
                      className={cn(
                        "rounded-xl p-4 border space-y-3 transition-all",
                        isClockedInActive
                          ? "cnit-clocked-in-purple"
                          : "bg-muted/10 border-muted-foreground/10"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 border-2 border-background shadow-sm shrink-0">
                            {item.employee.avatarUrl && (
                              <AvatarImage
                                src={item.employee.avatarUrl}
                                className="object-cover"
                              />
                            )}
                            <AvatarFallback
                              className={cn(
                                "text-white font-bold",
                                avatarColor(item.employee.fullName)
                              )}
                            >
                              {initials(item.employee.fullName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">
                              {item.employee.fullName}
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider truncate">
                              {item.employee.designation ?? "Team Member"}
                            </div>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {item.employee.department}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 py-2 border-y border-dashed">
                        <div>
                          <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                            Clock In
                          </p>
                          <p className="font-mono text-xs font-bold">
                            {item.log?.clockIn ? formatTime(item.log.clockIn) : "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                            Clock Out
                          </p>
                          <p className="font-mono text-xs font-bold">
                            {item.log?.clockOut ? formatTime(item.log.clockOut) : "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {renderRosterStatusPills(
                          item,
                          isNonWorkingDay,
                          overrideHoliday,
                          empBeforeStart
                        )}
                        {canManageRow &&
                          !item.log?.clockIn &&
                          item.leaveType === "FULL_DAY" && (
                            <Badge variant="outline" className="bg-muted/50 border-dashed shrink-0">
                              On Leave
                            </Badge>
                          )}
                        {canManageRow &&
                          !item.log?.clockIn &&
                          item.leaveType !== "FULL_DAY" &&
                          isNonWorkingDay &&
                          !overrideHoliday && (
                            <Badge variant="outline" className="bg-muted/50 border-dashed shrink-0">
                              Holiday
                            </Badge>
                          )}
                        {canManageRow &&
                          !item.log?.clockIn &&
                          item.leaveType !== "FULL_DAY" &&
                          (!isNonWorkingDay || overrideHoliday) && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={rowPunching}
                              onClick={() => void handleClockIn(item.employee.id)}
                              className="h-8 text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              {rowPunching ? (
                                <Loader2 className="h-3 w-3 animate-spin mr-1" />
                              ) : (
                                <LogIn className="h-3 w-3 mr-1" />
                              )}
                              Clock in
                            </Button>
                          )}
                        {canManageRow && item.log?.clockIn && !item.log.clockOut && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={rowPunching || rowCooldownMin > 0}
                            onClick={() => void handleClockOut(item.employee.id)}
                            className="border-primary text-primary hover:bg-primary/5 h-8 text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            {rowPunching ? (
                              <Loader2 className="h-3 w-3 animate-spin mr-1" />
                            ) : rowCooldownMin > 0 ? (
                              <>
                                <Lock className="h-3 w-3 mr-1 shrink-0 animate-pulse text-amber-500" />
                                Locked ({rowCooldownMin}m)
                              </>
                            ) : (
                              <>
                                <LogOut className="h-3 w-3 mr-1" /> Clock out
                              </>
                            )}
                          </Button>
                        )}
                        {canManageRow && item.log?.clockIn && item.log.clockOut && (
                          <span className="text-[10px] font-bold text-muted-foreground bg-muted/30 px-2 py-1 rounded shrink-0">
                            COMPLETED
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Reports & Logs */}
        <TabsContent value="reports" className="outline-none">
          <AttendanceReportsTab
            today={data.today}
            rangeStart={data.rangeStart}
            rangeEnd={data.rangeEnd}
            isAdmin={data.isAdmin}
            loading={loadingRange}
            employees={data.employees}
            logs={data.logs}
            onRangeChange={refreshDashboard}
            onOpenLatePermission={() => setLatePermOpen(true)}
            onOpenManualEntry={() => {
              setEditingLog(null);
              setManualOpen(true);
            }}
            onEditLog={(log) => {
              setEditingLog(log);
              setManualOpen(true);
            }}
            onDeleteLog={setDeleteLogTarget}
          />
        </TabsContent>

        {/* Tab 3: Late Permissions */}
        <TabsContent value="late_permissions" className="outline-none space-y-3">
          {data.latePermissions.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No late arrival permissions recorded.
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="font-bold">Date</TableHead>
                    <TableHead className="font-bold">Employee</TableHead>
                    <TableHead className="font-bold">Grace Window</TableHead>
                    <TableHead className="font-bold">Reason</TableHead>
                    <TableHead className="font-bold">Status</TableHead>
                    {data.isAdmin && (
                      <TableHead className="text-right font-bold">Review</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.latePermissions.map((lp) => (
                    <TableRow key={lp.id} className="hover:bg-muted/10">
                      <TableCell className="text-xs font-medium whitespace-nowrap">
                        {formatDate(lp.date)}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">{lp.employeeName}</TableCell>
                      <TableCell className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                        +{lp.permittedMinutes} mins
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                        {lp.reason ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            lp.approved
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px] font-bold"
                              : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px] font-bold"
                          }
                        >
                          {lp.approved ? "APPROVED" : "PENDING"}
                        </Badge>
                      </TableCell>
                      {data.isAdmin && (
                        <TableCell className="text-right whitespace-nowrap">
                          {!lp.approved ? (
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleReviewLatePerm(lp.id, "approve")}
                                className="h-7 px-2 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5 mr-1" /> Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleReviewLatePerm(lp.id, "reject")}
                                className="h-7 px-2 text-destructive cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              By {lp.approvedByName ?? "Admin"}
                            </span>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Tab 4: Holiday Calendar & Scheduled Holidays */}
        <TabsContent value="holidays" className="outline-none space-y-5">
          <HolidayCalendarCard
            holidays={data.holidays}
            isAdmin={data.isAdmin}
            onAddHoliday={() => setHolidayOpen(true)}
          />

          {data.holidays.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No company holidays configured yet.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.holidays.map((h) => (
                <Card
                  key={h.id}
                  className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12 flex items-center justify-between p-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
                      <Coffee className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{h.name}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(h.date)}</div>
                      {h.description && (
                        <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {h.description}
                        </div>
                      )}
                    </div>
                  </div>
                  {data.isAdmin && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setDeleteHolidayTarget(h)}
                      className="h-8 w-8 text-destructive shrink-0 cursor-pointer"
                      aria-label="Delete holiday"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {data.isAdmin && (
        <ManualAttendanceDialog
          open={manualOpen}
          onOpenChange={setManualOpen}
          editingLog={editingLog}
          today={data.today}
          employees={data.employees}
          onSaved={() => refreshDashboard()}
        />
      )}

      <LatePermissionDialog
        open={latePermOpen}
        onOpenChange={setLatePermOpen}
        isAdmin={data.isAdmin}
        today={data.today}
        officeStart={data.officeSettings.officeStart}
        employees={data.employees}
        onSaved={() => refreshDashboard()}
      />

      {data.isAdmin && (
        <AddHolidayDialog
          open={holidayOpen}
          onOpenChange={setHolidayOpen}
          today={data.today}
          onSaved={() => refreshDashboard()}
        />
      )}

      <AlertDialog
        open={Boolean(deleteLogTarget)}
        onOpenChange={(o) => !o && setDeleteLogTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Attendance Log?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently remove {deleteLogTarget?.employeeName}&apos;s punch on{" "}
              {deleteLogTarget ? formatDate(deleteLogTarget.date) : ""}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteLog}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              Delete Log
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteHolidayTarget)}
        onOpenChange={(o) => !o && setDeleteHolidayTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove Holiday &ldquo;{deleteHolidayTarget?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Removing this holiday restores normal working-day attendance tracking for{" "}
              {deleteHolidayTarget ? formatDate(deleteHolidayTarget.date) : ""}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteHoliday}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              Remove Holiday
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
