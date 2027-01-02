"use client";

import { type ComponentType, useMemo, useState } from "react";
import type { LeaveStatus, LeaveType } from "@prisma/client";
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  Trash2,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination } from "@/components/ui/pagination-controls";
import {
  cancelLeaveRequest,
  listLeaveRequests,
  reviewLeaveRequest,
  type LeaveDashboardPayload,
  type SerializedLeaveRequest,
} from "@/app/actions/leave";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { avatarColor, formatDate, initials, toLocalDateString } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TeamLeaveCalendar } from "./leave-calendar";
import { LeaveFormSheet } from "./leave-form-sheet";

interface LeaveViewProps {
  initialData: LeaveDashboardPayload;
}

const LEAVE_TYPE_STYLE: Record<LeaveType, string> = {
  SICK: "bg-rose-500/10 text-rose-500 border-rose-500/20",
  CASUAL: "bg-sky-500/10 text-sky-600 border-sky-500/20",
  ANNUAL: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  UNPAID: "bg-muted text-muted-foreground border-border",
};

const LEAVE_STATUS_STYLE: Record<LeaveStatus, string> = {
  PENDING: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  APPROVED: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  REJECTED: "bg-rose-500/10 text-rose-500 border-rose-500/20",
};

function formatTime12h(hhmm: string | null): string {
  if (!hhmm) return "";
  const parts = hhmm.split(":");
  const h = Number.parseInt(parts[0] ?? "0", 10);
  const m = Number.parseInt(parts[1] ?? "0", 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

/**
 * RFC-4180 compliant CSV cell encoder that neutralizes Excel/Sheets formula injection.
 */
function encodeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function sumLeaveDays(rows: SerializedLeaveRequest[]): number {
  const total = rows.reduce((sum, r) => sum + r.days, 0);
  return Math.round(total * 10) / 10;
}

export function LeaveView({ initialData }: LeaveViewProps) {
  const [data, setData] = useState<LeaveDashboardPayload>(initialData);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState<SerializedLeaveRequest | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    leave: SerializedLeaveRequest;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<SerializedLeaveRequest | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Reports filter state
  const todayIso = toLocalDateString();
  const [reportStart, setReportStart] = useState(() => `${todayIso.slice(0, 7)}-01`);
  const [reportEnd, setReportEnd] = useState(todayIso);
  const [reportStatus, setReportStatus] = useState<"ALL" | LeaveStatus>("ALL");
  const [leavePages, setLeavePages] = useState<Record<string, number>>({});

  const myLeaves = useMemo(
    () =>
      data.currentEmployeeId
        ? data.leaves.filter((l) => l.employeeId === data.currentEmployeeId)
        : data.leaves,
    [data.leaves, data.currentEmployeeId]
  );

  // Merge team approved calendar entries with accessible leaves for the interactive monthly calendar
  const calendarEntries = useMemo(() => {
    const byId = new Map<string, SerializedLeaveRequest>();
    for (const l of data.teamApprovedCalendar) {
      byId.set(l.id, l);
    }
    for (const l of data.leaves) {
      if (l.status !== "REJECTED") {
        byId.set(l.id, l);
      }
    }
    return Array.from(byId.values());
  }, [data.leaves, data.teamApprovedCalendar]);

  const reportRows = useMemo(
    () =>
      data.leaves.filter((l) => {
        if (reportStatus !== "ALL" && l.status !== reportStatus) return false;
        if (reportStart && l.toDate < reportStart) return false;
        if (reportEnd && l.fromDate > reportEnd) return false;
        return true;
      }),
    [data.leaves, reportStart, reportEnd, reportStatus]
  );

  const kpis = useMemo(() => {
    const pending = data.leaves.filter((l) => l.status === "PENDING");
    const approved = data.leaves.filter((l) => l.status === "APPROVED");
    const rejected = data.leaves.filter((l) => l.status === "REJECTED");
    return {
      pendingCount: pending.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      // True sum of leave days (half-days = 0.5, multi-day inclusive), NOT raw row count
      totalApprovedDays: sumLeaveDays(approved),
    };
  }, [data.leaves]);

  const reportStats = useMemo(() => {
    const approved = reportRows.filter((l) => l.status === "APPROVED").length;
    const pending = reportRows.filter((l) => l.status === "PENDING").length;
    const rejected = reportRows.filter((l) => l.status === "REJECTED").length;
    return {
      totalDays: sumLeaveDays(reportRows),
      approved,
      pending,
      rejected,
    };
  }, [reportRows]);

  async function refreshLeaves() {
    const res = await listLeaveRequests();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }

  async function submitReview() {
    if (!reviewTarget) return;
    setReviewing(true);
    const res = await reviewLeaveRequest({
      id: reviewTarget.leave.id,
      status: reviewTarget.decision,
      reviewNote,
    });
    setReviewing(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(
      reviewTarget.decision === "APPROVED" ? "Leave approved." : "Leave rejected."
    );
    setReviewTarget(null);
    setReviewNote("");
    await refreshLeaves();
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    const res = await cancelLeaveRequest(cancelTarget.id);
    setCancelling(false);
    setCancelTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Leave request removed.");
    await refreshLeaves();
  }

  function handleExportCsv() {
    const headers = [
      "Employee",
      "Department",
      "Leave Type",
      "From Date",
      "To Date",
      "Days",
      "Half Day",
      "Status",
      "Reason",
      "Reviewed By",
    ];
    const lines = [
      headers.map(encodeCsvCell).join(","),
      ...reportRows.map((l) =>
        [
          l.employeeName,
          l.employeeDepartment,
          l.type,
          l.fromDate,
          l.toDate,
          l.days,
          l.isHalfDay ? (l.halfDayPeriod ?? "YES") : "NO",
          l.status,
          l.reason ?? "",
          l.approvedByName ?? "",
        ]
          .map(encodeCsvCell)
          .join(",")
      ),
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `leave_report_${reportStart}_to_${reportEnd}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${reportRows.length} leave records to CSV.`);
  }

  function renderTable(
    rows: SerializedLeaveRequest[],
    showEmployee: boolean,
    cardTitle?: string
  ) {
    const pageKey = `${cardTitle ?? "default"}:${showEmployee ? "emp" : "self"}`;
    const totalPages = Math.max(1, Math.ceil(rows.length / 20));
    const currentPage = Math.min(leavePages[pageKey] ?? 1, totalPages);
    const startIndex = (currentPage - 1) * 20;
    const endIndex = Math.min(startIndex + 20, rows.length);
    const pagedRows = rows.slice(startIndex, endIndex);

    const content =
      rows.length === 0 ? (
        <div className="py-12 text-center text-sm text-muted-foreground italic">
          No leave requests found.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  {showEmployee && <TableHead className="font-bold">Employee</TableHead>}
                  <TableHead className="font-bold">Type</TableHead>
                  <TableHead className="font-bold">Dates</TableHead>
                  <TableHead className="font-bold">Days</TableHead>
                  <TableHead className="font-bold">Reason</TableHead>
                  <TableHead className="font-bold">Status</TableHead>
                  <TableHead className="text-right font-bold">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.map((l) => (
                  <TableRow key={l.id} className="hover:bg-muted/10 transition-colors">
                    {showEmployee && (
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-8 w-8 border shadow-sm">
                            {l.employeeAvatarUrl && (
                              <AvatarImage src={l.employeeAvatarUrl} className="object-cover" />
                            )}
                            <AvatarFallback
                              className={cn(
                                "text-white text-xs font-bold",
                                avatarColor(l.employeeName)
                              )}
                            >
                              {initials(l.employeeName)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-semibold text-sm">{l.employeeName}</div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                              {l.employeeDepartment}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize font-bold rounded-full text-[10px] px-2 py-0.5",
                            LEAVE_TYPE_STYLE[l.type]
                          )}
                        >
                          {l.type.toLowerCase()}
                        </Badge>
                        {l.isHalfDay && (
                          <Badge
                            variant="outline"
                            className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px] font-bold px-1.5 py-0.5"
                          >
                            ½ Day
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="font-semibold">
                        {formatDate(l.fromDate)}
                        {l.toDate !== l.fromDate ? ` – ${formatDate(l.toDate)}` : ""}
                      </div>
                      {l.isHalfDay && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                          {l.halfDayPeriod === "SECOND_HALF" ? "Afternoon" : "Morning"}
                          {l.startTime ? ` · from ${formatTime12h(l.startTime)}` : ""}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-bold text-sm">{l.days}d</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                      {l.reason ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "capitalize font-bold text-[10px] px-2 py-0.5",
                          LEAVE_STATUS_STYLE[l.status]
                        )}
                      >
                        {l.status.toLowerCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => setSelectedLeave(l)}
                          className="h-8 w-8 text-primary cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {data.isAdmin && l.status === "PENDING" && (
                          <>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              onClick={() => {
                                setReviewNote("");
                                setReviewTarget({ leave: l, decision: "APPROVED" });
                              }}
                              className="h-8 w-8 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10 cursor-pointer"
                              title="Approve"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              onClick={() => {
                                setReviewNote("");
                                setReviewTarget({ leave: l, decision: "REJECTED" });
                              }}
                              className="h-8 w-8 text-rose-500 border-rose-500/30 hover:bg-rose-500/10 cursor-pointer"
                              title="Reject"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        {(data.isAdmin ||
                          (l.employeeId === data.currentEmployeeId && l.status === "PENDING")) && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => setCancelTarget(l)}
                            className="h-8 w-8 text-destructive cursor-pointer"
                            title="Delete Request"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards (v1 dashed layout) */}
          <div className="md:hidden space-y-3">
            {pagedRows.map((l) => (
              <div
                key={l.id}
                className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {showEmployee && (
                      <Avatar className="h-9 w-9 border shadow-sm shrink-0">
                        {l.employeeAvatarUrl && (
                          <AvatarImage src={l.employeeAvatarUrl} className="object-cover" />
                        )}
                        <AvatarFallback
                          className={cn(
                            "text-white text-xs font-bold",
                            avatarColor(l.employeeName)
                          )}
                        >
                          {initials(l.employeeName)}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {showEmployee ? l.employeeName : `${l.type} Leave`}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {showEmployee ? l.employeeDepartment : formatDate(l.createdAt)}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "capitalize font-bold text-[10px] shrink-0",
                      LEAVE_STATUS_STYLE[l.status]
                    )}
                  >
                    {l.status.toLowerCase()}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 py-2 border-y border-dashed">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                      Duration ({l.days}d)
                    </p>
                    <p className="text-xs font-semibold">
                      {formatDate(l.fromDate)}
                      {l.toDate !== l.fromDate ? ` – ${formatDate(l.toDate)}` : ""}
                    </p>
                    {l.isHalfDay && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400">
                        Half Day · {l.halfDayPeriod === "SECOND_HALF" ? "Afternoon" : "Morning"}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                      Leave Type
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "capitalize font-bold rounded-full text-[10px]",
                        LEAVE_TYPE_STYLE[l.type]
                      )}
                    >
                      {l.type.toLowerCase()}
                    </Badge>
                  </div>
                </div>

                {l.reason && (
                  <p className="text-xs text-muted-foreground italic line-clamp-2">
                    &ldquo;{l.reason}&rdquo;
                  </p>
                )}

                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 w-8 p-0 text-primary border-primary/20 cursor-pointer"
                    onClick={() => setSelectedLeave(l)}
                    aria-label="View details"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  {data.isAdmin && l.status === "PENDING" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 w-8 p-0 text-emerald-600 border-emerald-500/20 cursor-pointer"
                        onClick={() => {
                          setReviewNote("");
                          setReviewTarget({ leave: l, decision: "APPROVED" });
                        }}
                        aria-label="Approve"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 w-8 p-0 text-destructive border-destructive/20 cursor-pointer"
                        onClick={() => {
                          setReviewNote("");
                          setReviewTarget({ leave: l, decision: "REJECTED" });
                        }}
                        aria-label="Reject"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  {(data.isAdmin ||
                    (l.employeeId === data.currentEmployeeId && l.status === "PENDING")) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0 text-destructive border-destructive/20 cursor-pointer hover:bg-destructive/10"
                      onClick={() => setCancelTarget(l)}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <DataPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={rows.length}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={(p) => setLeavePages((prev) => ({ ...prev, [pageKey]: p }))}
            className="mt-3"
          />
        </>
      );

    if (!cardTitle) return content;

    return (
      <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{cardTitle}</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">{content}</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<CalendarIcon className="h-5 w-5" />}
        title="Leave Requests"
        description="Approve or reject team leave applications and track approved leave days."
        actions={
          <Button
            onClick={() => setSheetOpen(true)}
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> New Request
          </Button>
        }
      />

      {/* v1 Stat KPI Cards (preserving true Total Approved Days sum) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Pending" value={String(kpis.pendingCount)} badge="warning" tone="warning" />
        <StatCard
          label="Approved"
          value={String(kpis.approvedCount)}
          badge="approved"
          tone="success"
        />
        <StatCard
          label="Total Approved Days"
          value={`${kpis.totalApprovedDays}d`}
          badge="days sum"
          tone="primary"
        />
        <StatCard
          label="Rejected"
          value={String(kpis.rejectedCount)}
          badge="rejected"
          tone="destructive"
        />
      </div>

      {/* Main Responsive Tabs */}
      <Tabs defaultValue={data.isAdmin ? "team" : "mine"} className="space-y-6">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList
            className={cn(
              "inline-flex w-auto md:grid md:w-full md:max-w-[750px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap",
              data.isAdmin ? "md:grid-cols-4" : "md:grid-cols-3"
            )}
          >
            {data.isAdmin && (
              <TabsTrigger
                value="team"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Users className="h-4 w-4" /> Staff Requests ({data.leaves.length})
              </TabsTrigger>
            )}
            <TabsTrigger
              value="mine"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <User className="h-4 w-4" /> My Requests ({myLeaves.length})
            </TabsTrigger>
            <TabsTrigger
              value="calendar"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <CalendarIcon className="h-4 w-4" /> Calendar
            </TabsTrigger>
            <TabsTrigger
              value="reports"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <FileText className="h-4 w-4" /> Reports
            </TabsTrigger>
          </TabsList>
        </div>

        {data.isAdmin && (
          <TabsContent value="team" className="outline-none">
            {renderTable(data.leaves, true, "Staff requests")}
          </TabsContent>
        )}

        <TabsContent value="mine" className="outline-none">
          {renderTable(myLeaves, false, "My requests")}
        </TabsContent>

        <TabsContent value="calendar" className="outline-none">
          <TeamLeaveCalendar leaves={calendarEntries} />
        </TabsContent>

        <TabsContent value="reports" className="outline-none">
          <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b bg-muted/5">
              <div>
                <CardTitle className="text-lg font-bold">Leave Report</CardTitle>
                <p className="text-xs text-muted-foreground">Detailed summary and history</p>
              </div>
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-[10px] font-bold uppercase min-w-[34px]">
                    From
                  </span>
                  <div className="flex-1 sm:w-[155px]">
                    <FlatDatePicker
                      date={reportStart}
                      onChange={setReportStart}
                      placeholder="From date"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground text-[10px] font-bold uppercase min-w-[20px]">
                    To
                  </span>
                  <div className="flex-1 sm:w-[155px]">
                    <FlatDatePicker
                      date={reportEnd}
                      onChange={setReportEnd}
                      placeholder="To date"
                    />
                  </div>
                </div>
                <Select
                  value={reportStatus}
                  onValueChange={(v) => setReportStatus(v as "ALL" | LeaveStatus)}
                >
                  <SelectTrigger className="w-full sm:w-32 h-10 rounded-xl cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Status</SelectItem>
                    <SelectItem value="APPROVED">Approved</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="REJECTED">Rejected</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                  className="h-9 cursor-pointer"
                >
                  <Download className="h-4 w-4 mr-1.5" /> Export Safe CSV
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <SummaryCard
                  label="Total Leave Days"
                  value={`${reportStats.totalDays}d`}
                  icon={CalendarIcon}
                  tone="primary"
                />
                <SummaryCard
                  label="Approved"
                  value={String(reportStats.approved)}
                  icon={CheckCircle2}
                  tone="success"
                />
                <SummaryCard
                  label="Pending"
                  value={String(reportStats.pending)}
                  icon={Clock}
                  tone="warning"
                />
                <SummaryCard
                  label="Rejected"
                  value={String(reportStats.rejected)}
                  icon={XCircle}
                  tone="destructive"
                />
              </div>

              {renderTable(reportRows, data.isAdmin)}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LeaveFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        isAdmin={data.isAdmin}
        currentEmployeeId={data.currentEmployeeId}
        employees={data.employees}
        onCreated={refreshLeaves}
      />

      {/* v1 Leave Application Details Modal */}
      <Dialog open={Boolean(selectedLeave)} onOpenChange={(o) => !o && setSelectedLeave(null)}>
        <DialogContent className="sm:max-w-[520px] rounded-[1.5rem] p-5 gap-3">
          {selectedLeave && (
            <>
              <DialogHeader className="space-y-1">
                <DialogTitle className="text-lg font-bold text-center">
                  Leave Application Details
                </DialogTitle>
                <DialogDescription className="text-center text-xs">
                  Submitted on {formatDate(selectedLeave.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 overflow-hidden">
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-muted-foreground/10">
                  <Avatar className="h-10 w-10 border shadow-sm shrink-0">
                    {selectedLeave.employeeAvatarUrl && (
                      <AvatarImage
                        src={selectedLeave.employeeAvatarUrl}
                        className="object-cover"
                      />
                    )}
                    <AvatarFallback
                      className={cn(
                        "text-xs font-bold text-white",
                        avatarColor(selectedLeave.employeeName)
                      )}
                    >
                      {initials(selectedLeave.employeeName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm truncate">{selectedLeave.employeeName}</div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                      {selectedLeave.employeeDepartment}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "capitalize font-bold text-[10px] shrink-0",
                      LEAVE_STATUS_STYLE[selectedLeave.status]
                    )}
                  >
                    {selectedLeave.status.toLowerCase()}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-4 px-1">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                      Leave Type
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "capitalize font-bold px-2 py-0.5 rounded-full text-[10px]",
                        LEAVE_TYPE_STYLE[selectedLeave.type]
                      )}
                    >
                      {selectedLeave.type.toLowerCase()}
                    </Badge>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                      Duration ({selectedLeave.days}d)
                    </p>
                    {selectedLeave.isHalfDay ? (
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-primary break-words">
                          {formatDate(selectedLeave.fromDate)}
                        </p>
                        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Half Day ·{" "}
                          {selectedLeave.halfDayPeriod === "SECOND_HALF" ? "Afternoon" : "Morning"}
                          {selectedLeave.startTime
                            ? ` (from ${formatTime12h(selectedLeave.startTime)})`
                            : ""}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs font-bold text-primary break-words">
                        {formatDate(selectedLeave.fromDate)}
                        {selectedLeave.toDate !== selectedLeave.fromDate
                          ? ` – ${formatDate(selectedLeave.toDate)}`
                          : ""}
                      </p>
                    )}
                  </div>
                </div>

                {selectedLeave.reason && (
                  <div className="space-y-1 px-1">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">
                      Reason
                    </p>
                    <div className="p-2.5 border rounded-xl bg-muted/20 text-xs leading-relaxed italic text-muted-foreground border-dashed break-words">
                      &ldquo;{selectedLeave.reason}&rdquo;
                    </div>
                  </div>
                )}

                {selectedLeave.approvedAt && (
                  <div className="pt-2 border-t border-dashed text-[10px] text-muted-foreground italic text-center">
                    Processed on {formatDate(selectedLeave.approvedAt)}
                    {selectedLeave.approvedByName ? ` by ${selectedLeave.approvedByName}` : ""}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                {data.isAdmin && selectedLeave.status === "PENDING" && (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      className="flex-1 rounded-xl h-9 font-bold text-xs cursor-pointer"
                      onClick={() => {
                        const target = selectedLeave;
                        setSelectedLeave(null);
                        setReviewNote("");
                        setReviewTarget({ leave: target, decision: "REJECTED" });
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      type="button"
                      className="flex-1 rounded-xl h-9 font-bold text-xs cursor-pointer"
                      onClick={() => {
                        const target = selectedLeave;
                        setSelectedLeave(null);
                        setReviewNote("");
                        setReviewTarget({ leave: target, decision: "APPROVED" });
                      }}
                    >
                      Approve
                    </Button>
                  </div>
                )}
                {(data.isAdmin ||
                  (selectedLeave.employeeId === data.currentEmployeeId &&
                    selectedLeave.status === "PENDING")) && (
                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full rounded-xl h-9 font-bold text-xs cursor-pointer bg-destructive/10 text-destructive hover:bg-destructive/20 border-none"
                    onClick={() => {
                      const target = selectedLeave;
                      setSelectedLeave(null);
                      setCancelTarget(target);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete Request
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full rounded-xl h-9 font-bold text-xs cursor-pointer"
                  onClick={() => setSelectedLeave(null)}
                >
                  Close
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Review (Approve / Reject) Dialog */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => !o && setReviewTarget(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl p-5 space-y-3">
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.decision === "APPROVED"
                ? "Approve Leave Request"
                : "Reject Leave Request"}
            </DialogTitle>
            <DialogDescription>
              {reviewTarget?.leave.employeeName} · {reviewTarget?.leave.days} day(s) starting{" "}
              {reviewTarget ? formatDate(reviewTarget.leave.fromDate) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="leave-review-note" className="text-xs">
              {reviewTarget?.decision === "REJECTED"
                ? "Rejection Reason (Recommended)"
                : "Approval Note (Optional)"}
            </Label>
            <Textarea
              id="leave-review-note"
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                reviewTarget?.decision === "REJECTED"
                  ? "e.g. Critical client release scheduled on these dates"
                  : "e.g. Approved — please hand over active tasks before leave"
              }
            />
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewTarget(null)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={reviewTarget?.decision === "REJECTED" ? "destructive" : "default"}
              disabled={reviewing}
              onClick={() => void submitReview()}
              className="cursor-pointer"
            >
              {reviewing && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Confirm {reviewTarget?.decision === "APPROVED" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(o) => !o && setCancelTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Leave Request?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently remove this {cancelTarget?.type.toLowerCase()} leave request (
              {cancelTarget?.days}d)?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Keep</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmCancel}
              disabled={cancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {cancelling && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Remove Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  badge: string;
  tone: "success" | "warning" | "destructive" | "primary";
}

function StatCard({ label, value, badge, tone }: StatCardProps) {
  const pillCls = {
    success: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    warning: "bg-amber-500/15 text-amber-600 border-amber-500/20",
    destructive: "bg-rose-500/10 text-rose-500 border-rose-500/20",
    primary: "bg-primary/10 text-primary border-primary/20",
  }[tone];

  return (
    <Card className="bg-card/75 border-primary/12 shadow-sm">
      <CardContent className="p-5">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="flex items-end gap-2.5 mt-1">
          <p className="text-3xl font-bold">{value}</p>
          <Badge variant="outline" className={cn("text-[10px] capitalize", pillCls)}>
            {badge}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

interface SummaryCardProps {
  label: string;
  value: string;
  icon: ComponentType<{ className?: string }>;
  tone: "success" | "warning" | "destructive" | "primary";
}

function SummaryCard({ label, value, icon: Icon, tone }: SummaryCardProps) {
  const color = {
    success: "text-emerald-600",
    warning: "text-amber-600",
    destructive: "text-rose-500",
    primary: "text-primary",
  }[tone];

  return (
    <div className="p-3 rounded-lg border bg-card/65">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
      <div className="flex items-center justify-between">
        <span className={cn("text-xl font-bold", color)}>{value}</span>
        <Icon className="h-4 w-4 text-muted-foreground/50" />
      </div>
    </div>
  );
}
