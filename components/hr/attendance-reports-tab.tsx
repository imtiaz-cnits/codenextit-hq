"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileDown,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  SerializedAttendanceEmployee,
  SerializedAttendanceLog,
} from "@/app/actions/attendance";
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
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Label } from "@/components/ui/label";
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
import { avatarColor, formatDate, formatTime, initials } from "@/lib/format";
import { cn } from "@/lib/utils";

type RangePreset = "today" | "this_week" | "this_month" | "last_month" | "custom";

interface AttendanceReportsTabProps {
  today: string;
  rangeStart: string;
  rangeEnd: string;
  isAdmin: boolean;
  loading: boolean;
  employees: SerializedAttendanceEmployee[];
  logs: SerializedAttendanceLog[];
  onRangeChange: (start: string, end: string, employeeId?: string) => Promise<void>;
  onOpenLatePermission?: () => void;
  onOpenManualEntry: () => void;
  onEditLog: (log: SerializedAttendanceLog) => void;
  onDeleteLog: (log: SerializedAttendanceLog) => void;
}

function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return "In Progress";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

function computePresetDates(preset: Exclude<RangePreset, "custom">, todayIso: string): {
  start: string;
  end: string;
} {
  const [y, m, d] = todayIso.split("-").map((n) => Number.parseInt(n, 10));
  const baseUtc = new Date(Date.UTC(y, m - 1, d));

  if (preset === "today") {
    return { start: todayIso, end: todayIso };
  }
  if (preset === "this_week") {
    const startUtc = new Date(baseUtc.getTime() - 6 * 24 * 60 * 60 * 1000);
    return { start: startUtc.toISOString().slice(0, 10), end: todayIso };
  }
  if (preset === "this_month") {
    const startUtc = new Date(Date.UTC(y, m - 1, 1));
    return { start: startUtc.toISOString().slice(0, 10), end: todayIso };
  }
  const lastStart = new Date(Date.UTC(y, m - 2, 1));
  const lastEnd = new Date(Date.UTC(y, m - 1, 0));
  return {
    start: lastStart.toISOString().slice(0, 10),
    end: lastEnd.toISOString().slice(0, 10),
  };
}

export function AttendanceReportsTab({
  today,
  rangeStart,
  rangeEnd,
  isAdmin,
  loading,
  employees,
  logs,
  onRangeChange,
  onOpenLatePermission,
  onOpenManualEntry,
  onEditLog,
  onDeleteLog,
}: AttendanceReportsTabProps) {
  const [rangeType, setRangeType] = useState<RangePreset>("this_month");
  const [customStart, setCustomStart] = useState(rangeStart);
  const [customEnd, setCustomEnd] = useState(rangeEnd);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "on_time" | "late" | "excused">("all");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);

  const employeeAvatarMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const emp of employees) {
      map.set(emp.id, emp.avatarUrl);
    }
    return map;
  }, [employees]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (statusFilter === "late" && !log.isLate) return false;
      if (statusFilter === "on_time" && (log.isLate || log.hasLatePermission)) return false;
      if (statusFilter === "excused" && !log.hasLatePermission) return false;
      return true;
    });
  }, [logs, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLogs = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredLogs.slice(startIdx, startIdx + pageSize);
  }, [filteredLogs, safePage, pageSize]);

  const summary = useMemo(() => {
    let lateCount = 0;
    let totalMinutes = 0;
    for (const l of filteredLogs) {
      if (l.isLate) lateCount += 1;
      if (l.durationMinutes) totalMinutes += l.durationMinutes;
    }
    return {
      totalRecords: filteredLogs.length,
      lateCount,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
    };
  }, [filteredLogs]);

  // Changing rangeType immediately updates dates and fetches records from Prisma
  async function handlePresetChange(nextPreset: RangePreset) {
    setRangeType(nextPreset);
    setCurrentPage(1);
    if (nextPreset === "custom") return;
    const { start, end } = computePresetDates(nextPreset, today);
    setCustomStart(start);
    setCustomEnd(end);
    await onRangeChange(start, end, employeeFilter === "all" ? undefined : employeeFilter);
  }

  async function handleEmployeeChange(nextEmp: string) {
    setEmployeeFilter(nextEmp);
    setCurrentPage(1);
    await onRangeChange(customStart, customEnd, nextEmp === "all" ? undefined : nextEmp);
  }

  async function handleApplyCustom() {
    if (!customStart || !customEnd) {
      toast.error("Select both start and end dates.");
      return;
    }
    setCurrentPage(1);
    await onRangeChange(
      customStart,
      customEnd,
      employeeFilter === "all" ? undefined : employeeFilter
    );
  }

  async function handleExportPdf() {
    setExportingPdf(true);
    try {
      const { downloadAttendanceReportPdf } = await import("@/lib/pdf/attendance");
      await downloadAttendanceReportPdf({
        logs: filteredLogs,
        rangeStart: customStart,
        rangeEnd: customEnd,
      });
      toast.success("Attendance report PDF downloaded.");
    } catch {
      toast.error("Failed to generate attendance PDF.");
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <Card className="bg-card/60 border-border/60 shadow-md overflow-hidden">
      <CardHeader className="p-4 sm:px-6 sm:pb-4 border-b bg-muted/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg">Attendance Reports</CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              View and export historical attendance data ({customStart} to {customEnd}).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            {isAdmin && onOpenLatePermission && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 sm:flex-none h-9 font-semibold border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                onClick={onOpenLatePermission}
              >
                <Clock className="h-4 w-4 mr-1.5" /> Late Permission
              </Button>
            )}
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 sm:flex-none h-10 font-semibold border-primary/50 text-primary hover:bg-primary/5 cursor-pointer"
                onClick={onOpenManualEntry}
              >
                <Plus className="h-4 w-4 mr-1.5" /> Manual Entry
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingPdf}
              onClick={() => void handleExportPdf()}
              className="flex-1 sm:flex-none h-10 font-semibold cursor-pointer"
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <FileDown className="h-4 w-4 mr-1.5 text-red-500" />
              )}
              Export PDF
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-3 sm:p-6 space-y-5">
        {/* Tinted v1 Filter Bar */}
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-end gap-3 sm:gap-4 p-4 sm:p-5 rounded-xl bg-muted/20 border border-muted-foreground/10">
          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Range Type
            </Label>
            <Select
              value={rangeType}
              onValueChange={(v) => void handlePresetChange(v as RangePreset)}
            >
              <SelectTrigger className="w-full sm:w-[150px] py-[6px] h-10 rounded-xl shadow-sm cursor-pointer">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="this_week">Last 7 Days</SelectItem>
                <SelectItem value="this_month">This Month</SelectItem>
                <SelectItem value="last_month">Last Month</SelectItem>
                <SelectItem value="custom">Custom Range</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {rangeType === "custom" && (
            <div className="grid grid-cols-1 sm:flex items-end gap-3 w-full sm:w-auto">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  From
                </Label>
                <div className="w-full sm:w-[170px]">
                  <FlatDatePicker
                    date={customStart}
                    onChange={setCustomStart}
                    placeholder="Start date"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  To
                </Label>
                <div className="w-full sm:w-[170px]">
                  <FlatDatePicker
                    date={customEnd}
                    onChange={setCustomEnd}
                    placeholder="End date"
                  />
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={loading}
                onClick={() => void handleApplyCustom()}
                className="h-9 cursor-pointer"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                Apply
              </Button>
            </div>
          )}

          {isAdmin && (
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Staff Wise
              </Label>
              <Select
                value={employeeFilter}
                onValueChange={(v) => void handleEmployeeChange(v)}
              >
                <SelectTrigger className="w-full sm:w-[180px] py-[6px] h-10 rounded-xl shadow-sm cursor-pointer">
                  <SelectValue placeholder="All Employees" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all">All Staff</SelectItem>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Status Filter
            </Label>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as typeof statusFilter);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[150px] py-[6px] h-10 rounded-xl shadow-sm cursor-pointer">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="on_time">On Time Only</SelectItem>
                <SelectItem value="late">Late Only</SelectItem>
                <SelectItem value="excused">Permitted Late</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground sm:ml-auto pt-1">
            <span>
              Records: <strong className="text-foreground">{summary.totalRecords}</strong>
            </span>
            <span>·</span>
            <span>
              Late: <strong className="text-rose-500">{summary.lateCount}</strong>
            </span>
            <span>·</span>
            <span>
              Hours: <strong className="text-foreground">{summary.totalHours}h</strong>
            </span>
          </div>
        </div>

        {/* Desktop Report Table */}
        <div className="hidden md:block rounded-xl border shadow-sm overflow-x-auto scrollbar-hide">
          <div className="min-w-[760px]">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="py-2.5 px-4 font-bold">Date</TableHead>
                  <TableHead className="py-2.5 px-4 font-bold">Employee</TableHead>
                  <TableHead className="py-2.5 px-4 font-bold">Clock In</TableHead>
                  <TableHead className="py-2.5 px-4 font-bold">Clock Out</TableHead>
                  <TableHead className="py-2.5 px-4 font-bold">Duration</TableHead>
                  <TableHead className="py-2.5 px-4 font-bold">Status</TableHead>
                  {isAdmin && (
                    <TableHead className="py-2.5 px-4 text-right font-bold">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedLogs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isAdmin ? 7 : 6}
                      className="h-32 text-center text-muted-foreground italic"
                    >
                      No records found for selected period and filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLogs.map((log) => (
                    <TableRow key={log.id} className="hover:bg-muted/5">
                      <TableCell className="py-2.5 px-4 font-medium text-sm whitespace-nowrap">
                        {formatDate(log.date)}
                      </TableCell>
                      <TableCell className="py-2.5 px-4">
                        <div className="font-semibold text-sm">{log.employeeName}</div>
                        <div className="text-[10px] text-muted-foreground">{log.department}</div>
                      </TableCell>
                      <TableCell className="py-2.5 px-4 font-mono text-xs font-bold">
                        {log.clockIn ? formatTime(log.clockIn) : "—"}
                      </TableCell>
                      <TableCell className="py-2.5 px-4 font-mono text-xs font-bold">
                        {log.clockOut ? formatTime(log.clockOut) : "—"}
                      </TableCell>
                      <TableCell className="py-2.5 px-4 text-xs text-muted-foreground font-medium">
                        {formatDurationMinutes(log.durationMinutes)}
                      </TableCell>
                      <TableCell className="py-2.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="secondary"
                            className="px-2 py-0.5 text-[10px] font-bold"
                          >
                            {log.clockOut ? "PRESENT" : "ACTIVE"}
                          </Badge>
                          {log.hasLatePermission && !log.isLate && (
                            <Badge
                              variant="outline"
                              className="bg-blue-500/10 text-blue-600 border-blue-500/20 px-2 py-0.5 text-[10px] font-bold"
                            >
                              PERMITTED LATE
                            </Badge>
                          )}
                          {log.isLate && (
                            <Badge
                              variant="destructive"
                              className="bg-red-500/10 text-red-600 border-red-500/20 px-2 py-0.5 text-[10px] font-bold"
                            >
                              LATE (+{log.lateByMinutes}m)
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => onEditLog(log)}
                              className="h-8 w-8 text-primary cursor-pointer"
                              aria-label="Edit log"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => onDeleteLog(log)}
                              className="h-8 w-8 text-destructive cursor-pointer"
                              aria-label="Delete log"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Mobile Report Cards */}
        <div className="md:hidden space-y-3">
          {paginatedLogs.length === 0 ? (
            <div className="h-32 flex items-center justify-center text-muted-foreground italic text-sm bg-muted/5 rounded-xl border border-dashed">
              No records found for selected filters.
            </div>
          ) : (
            paginatedLogs.map((log) => {
              const avatarUrl = employeeAvatarMap.get(log.employeeId) ?? null;
              return (
                <div
                  key={log.id}
                  className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">Date</p>
                      <p className="font-semibold text-sm">{formatDate(log.date)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">Status</p>
                      <div className="flex flex-wrap justify-end gap-1 mt-0.5">
                        <Badge variant="secondary" className="px-2 py-0.5 text-[10px] font-bold">
                          {log.clockOut ? "PRESENT" : "ACTIVE"}
                        </Badge>
                        {log.hasLatePermission && !log.isLate && (
                          <Badge
                            variant="outline"
                            className="bg-blue-500/10 text-blue-600 border-blue-500/20 px-2 py-0.5 text-[10px] font-bold"
                          >
                            PERMITTED LATE
                          </Badge>
                        )}
                        {log.isLate && (
                          <Badge
                            variant="destructive"
                            className="bg-red-500/10 text-red-600 border-red-500/20 px-2 py-0.5 text-[10px] font-bold"
                          >
                            LATE (+{log.lateByMinutes}m)
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 py-2 border-y border-dashed">
                    <Avatar className="h-8 w-8 border shadow-sm">
                      {avatarUrl && <AvatarImage src={avatarUrl} className="object-cover" />}
                      <AvatarFallback
                        className={cn(
                          "text-[10px] text-white font-bold",
                          avatarColor(log.employeeName)
                        )}
                      >
                        {initials(log.employeeName)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-semibold text-sm">{log.employeeName}</p>
                      <p className="text-[10px] text-muted-foreground">{log.department}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Clock In
                      </p>
                      <p className="font-mono text-xs font-bold">
                        {log.clockIn ? formatTime(log.clockIn) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Clock Out
                      </p>
                      <p className="font-mono text-xs font-bold">
                        {log.clockOut ? formatTime(log.clockOut) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Duration
                      </p>
                      <p className="text-xs font-semibold">
                        {formatDurationMinutes(log.durationMinutes)}
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 w-8 p-0 text-primary border-primary/20 cursor-pointer"
                        onClick={() => onEditLog(log)}
                        aria-label="Edit log"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 w-8 p-0 text-destructive border-destructive/20 cursor-pointer"
                        onClick={() => onDeleteLog(log)}
                        aria-label="Delete log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </CardContent>

      {/* Bottom v1 Pagination Bar */}
      {filteredLogs.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-t bg-muted/20">
          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <p className="text-[11px] sm:text-xs text-muted-foreground">
              Showing{" "}
              <span className="font-bold text-foreground">{paginatedLogs.length}</span> of{" "}
              <span className="font-bold text-foreground">{filteredLogs.length}</span> records
            </p>
            <div className="flex items-center gap-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Show</Label>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-7 w-16 text-xs rounded-md cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1 sm:gap-1.5 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-md px-2 text-[11px] sm:text-xs cursor-pointer"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={safePage === 1}
            >
              <ChevronLeft className="h-4 w-4 mr-0 sm:mr-1" />{" "}
              <span className="hidden sm:inline">Prev</span>
            </Button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum = i + 1;
                if (totalPages > 5 && safePage > 3) {
                  pageNum = safePage - 2 + i;
                  if (pageNum > totalPages) pageNum = totalPages - (4 - i);
                }
                if (pageNum <= 0 || pageNum > totalPages) return null;
                return (
                  <Button
                    key={pageNum}
                    type="button"
                    variant={safePage === pageNum ? "default" : "outline"}
                    size="sm"
                    className="h-8 w-8 p-0 text-xs rounded-md cursor-pointer"
                    onClick={() => setCurrentPage(pageNum)}
                  >
                    {pageNum}
                  </Button>
                );
              })}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-md px-2 text-[11px] sm:text-xs cursor-pointer"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={safePage === totalPages}
            >
              <span className="hidden sm:inline">Next</span>{" "}
              <ChevronRight className="h-4 w-4 ml-0 sm:ml-1" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
