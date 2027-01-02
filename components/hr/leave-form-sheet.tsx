"use client";

import { useEffect, useMemo, useState } from "react";
import type { HalfDayPeriod, LeaveType } from "@prisma/client";
import { CalendarDays, FileText, Info, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { submitLeaveRequest } from "@/app/actions/leave";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { FlatTimePicker } from "@/components/ui/flat-time-picker";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toLocalDateString } from "@/lib/format";
import { cn } from "@/lib/utils";

interface LeaveFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  currentEmployeeId: string | null;
  employees: Array<{ id: string; fullName: string; department: string }>;
  onCreated: () => Promise<void>;
}

function previewDays(fromDate: string, toDate: string, isHalfDay: boolean): number {
  if (isHalfDay) return 0.5;
  if (!fromDate || !toDate) return 1;
  const f = new Date(`${fromDate}T00:00:00Z`).getTime();
  const t = new Date(`${toDate}T00:00:00Z`).getTime();
  if (Number.isNaN(f) || Number.isNaN(t) || t < f) return 1;
  return Math.round((t - f) / 86400000) + 1;
}

export function LeaveFormSheet({
  open,
  onOpenChange,
  isAdmin,
  currentEmployeeId,
  employees,
  onCreated,
}: LeaveFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [employeeId, setEmployeeId] = useState(currentEmployeeId ?? employees[0]?.id ?? "");
  const [type, setType] = useState<LeaveType>("CASUAL");
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<HalfDayPeriod>("FIRST_HALF");
  const [startTime, setStartTime] = useState("15:00");
  const [fromDate, setFromDate] = useState(() => toLocalDateString());
  const [toDate, setToDate] = useState(() => toLocalDateString());
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setEmployeeId(currentEmployeeId ?? employees[0]?.id ?? "");
    setType("CASUAL");
    setIsHalfDay(false);
    setHalfDayPeriod("FIRST_HALF");
    setStartTime("15:00");
    const today = toLocalDateString();
    setFromDate(today);
    setToDate(today);
    setReason("");
  }, [open, currentEmployeeId, employees]);

  const computedDays = useMemo(
    () => previewDays(fromDate, toDate, isHalfDay),
    [fromDate, toDate, isHalfDay]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await submitLeaveRequest({
      employeeId: isAdmin && employeeId ? employeeId : undefined,
      type,
      fromDate,
      toDate: isHalfDay ? fromDate : toDate,
      isHalfDay,
      halfDayPeriod: isHalfDay ? halfDayPeriod : null,
      startTime: isHalfDay ? startTime : null,
      reason,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Leave request submitted.");
    onOpenChange(false);
    await onCreated();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>Apply for Leave</SheetTitle>
            <SheetDescription>
              Submit a full-day date range or half-day leave request for approval.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<CalendarDays />} title="Leave Details">
              {isAdmin && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Employee</Label>
                  <Select value={employeeId} onValueChange={setEmployeeId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id} className="cursor-pointer">
                          {emp.fullName} ({emp.department})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">Leave Type</Label>
                <Select value={type} onValueChange={(v) => setType(v as LeaveType)}>
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASUAL" className="cursor-pointer">
                      Casual Leave (নৈমিত্তিক ছুটি)
                    </SelectItem>
                    <SelectItem value="SICK" className="cursor-pointer">
                      Sick Leave (অসুস্থতা জনিত ছুটি)
                    </SelectItem>
                    <SelectItem value="ANNUAL" className="cursor-pointer">
                      Annual Leave (বার্ষিক ছুটি)
                    </SelectItem>
                    <SelectItem value="UNPAID" className="cursor-pointer">
                      Unpaid Leave (বিনা বেতনে ছুটি)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Leave Duration</Label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-muted/40 rounded-lg border">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setIsHalfDay(false)}
                    className={cn(
                      "h-9 rounded-md text-xs font-semibold transition-all cursor-pointer",
                      !isHalfDay
                        ? "bg-background shadow-sm text-primary hover:bg-background"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Full Day(s)
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setIsHalfDay(true);
                      setToDate(fromDate);
                    }}
                    className={cn(
                      "h-9 rounded-md text-xs font-semibold transition-all cursor-pointer",
                      isHalfDay
                        ? "bg-background shadow-sm text-primary hover:bg-background"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Half Day
                  </Button>
                </div>
              </div>

              {isHalfDay ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Date</Label>
                    <FlatDatePicker
                      date={fromDate}
                      onChange={(d) => {
                        setFromDate(d);
                        setToDate(d);
                      }}
                      placeholder="Select leave date"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Half Period</Label>
                    <Select
                      value={halfDayPeriod}
                      onValueChange={(v) => setHalfDayPeriod(v as HalfDayPeriod)}
                    >
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FIRST_HALF" className="cursor-pointer">
                          First Half (Morning) — সকাল
                        </SelectItem>
                        <SelectItem value="SECOND_HALF" className="cursor-pointer">
                          Second Half (Afternoon) — বিকাল
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Leave Start Time (optional)</Label>
                    <FlatTimePicker
                      value={startTime}
                      onChange={setStartTime}
                      placeholder="e.g. 1:30 PM (when leaving early)"
                    />
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-muted-foreground bg-slate-50/70 dark:bg-white/[0.03] rounded-lg p-2.5 border border-dashed">
                    <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                    <span>
                      <strong className="text-foreground">Half-day leave</strong> = 0.5 day deducted
                      from leave balance. Attendance clock-in remains allowed on half-day leave dates.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs">From</Label>
                    <FlatDatePicker
                      date={fromDate}
                      onChange={(d) => {
                        setFromDate(d);
                        if (toDate && d > toDate) setToDate(d);
                      }}
                      placeholder="Start date"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">To</Label>
                    <FlatDatePicker date={toDate} onChange={setToDate} placeholder="End date" />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-muted-foreground">Calculated Leave Duration</span>
                <Badge variant="secondary" className="font-bold">
                  {computedDays} {computedDays === 1 ? "day" : "days"}
                </Badge>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<FileText />} title="Reason">
              <div className="space-y-1.5">
                <Label htmlFor="leave-reason" className="text-xs">
                  Reason
                </Label>
                <Textarea
                  id="leave-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Family event out of town, medical rest..."
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter className="mt-0">
              <Button type="submit" disabled={submitting} className="w-full cursor-pointer">
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Submit Request
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
