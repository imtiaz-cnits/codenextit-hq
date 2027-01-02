"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  adminUpsertAttendanceLog,
  createHoliday,
  requestLatePermission,
  type SerializedAttendanceEmployee,
  type SerializedAttendanceLog,
} from "@/app/actions/attendance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { FlatTimePicker } from "@/components/ui/flat-time-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

function formatGraceUntil(officeStart: string, extraMinutes: number): string {
  const parts = officeStart.split(":");
  const h = Number.parseInt(parts[0] ?? "11", 10) || 0;
  const m = Number.parseInt(parts[1] ?? "0", 10) || 0;
  const total = h * 60 + m + Math.max(0, extraMinutes);
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const ampm = hh >= 12 ? "PM" : "AM";
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}

interface ManualAttendanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLog: SerializedAttendanceLog | null;
  today: string;
  employees: SerializedAttendanceEmployee[];
  onSaved: () => Promise<void>;
}

export function ManualAttendanceDialog({
  open,
  onOpenChange,
  editingLog,
  today,
  employees,
  onSaved,
}: ManualAttendanceDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(today);
  const [clockInTime, setClockInTime] = useState("11:00");
  const [clockOutTime, setClockOutTime] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingLog) {
      setEmployeeId(editingLog.employeeId);
      setDate(editingLog.date);
      setClockInTime(editingLog.clockInDhakaHHMM ?? "11:00");
      setClockOutTime(editingLog.clockOutDhakaHHMM ?? "");
      setNotes(editingLog.notes ?? "");
    } else {
      setEmployeeId(employees[0]?.id ?? "");
      setDate(today);
      setClockInTime("11:00");
      setClockOutTime("20:00");
      setNotes("");
    }
  }, [open, editingLog, employees, today]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!employeeId) {
      toast.error("Please select an employee.");
      return;
    }
    setSubmitting(true);
    const res = await adminUpsertAttendanceLog({
      id: editingLog?.id ?? null,
      employeeId,
      date,
      clockInTime,
      clockOutTime: clockOutTime || null,
      notes,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editingLog ? "Attendance log updated." : "Manual attendance entry saved.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl p-4 sm:p-5 gap-3">
        <DialogHeader className="space-y-1">
          <div className="mx-auto p-2 rounded-full bg-primary/10 w-fit">
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <DialogTitle className="text-base font-bold text-center">
            {editingLog ? "Edit Attendance Punch" : "Manual Attendance Entry"}
          </DialogTitle>
          <DialogDescription className="text-center text-[11px] leading-snug">
            Times are recorded strictly in Bangladesh Standard Time (Asia/Dhaka).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Employee</Label>
            <Select value={employeeId} onValueChange={setEmployeeId} disabled={Boolean(editingLog)}>
              <SelectTrigger className="cursor-pointer">
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Date</Label>
            <FlatDatePicker date={date} onChange={setDate} placeholder="Select attendance date" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Clock In (BD Time)</Label>
              <FlatTimePicker
                value={clockInTime}
                onChange={setClockInTime}
                placeholder="Clock-in time"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Clock Out (Optional)</Label>
              <FlatTimePicker
                value={clockOutTime}
                onChange={setClockOutTime}
                placeholder="Clock-out time"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="att-manual-notes" className="text-xs">
              Notes
            </Label>
            <Textarea
              id="att-manual-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Missed punch corrected by HR, client site visit"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="cursor-pointer">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Entry
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface LatePermissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  today: string;
  officeStart?: string;
  employees: SerializedAttendanceEmployee[];
  onSaved: () => Promise<void>;
}

const LATE_PRESETS = [
  { mins: 60, label: "1h" },
  { mins: 90, label: "1.5h" },
  { mins: 120, label: "2h" },
  { mins: 150, label: "2.5h" },
] as const;

export function LatePermissionDialog({
  open,
  onOpenChange,
  isAdmin,
  today,
  officeStart = "11:00",
  employees,
  onSaved,
}: LatePermissionDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [permittedMinutes, setPermittedMinutes] = useState(60);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setEmployeeId(employees[0]?.id ?? "");
    setDate(today);
    setPermittedMinutes(60);
    setReason("");
  }, [open, employees, today]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await requestLatePermission({
      employeeId: isAdmin && employeeId ? employeeId : undefined,
      date,
      permittedMinutes: permittedMinutes > 0 ? permittedMinutes : 60,
      reason,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(
      res.data.approved
        ? "Late permission granted."
        : "Late permission request submitted for admin approval."
    );
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl p-4 sm:p-5 gap-3">
        <DialogHeader className="space-y-1">
          <div className="mx-auto p-2 rounded-full bg-blue-500/10 w-fit">
            <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <DialogTitle className="text-base font-bold text-center">
            {isAdmin ? "Grant Late Permission" : "Request Late Permission"}
          </DialogTitle>
          <DialogDescription className="text-center text-[11px] leading-snug">
            Pre-approve a staff member&apos;s late arrival within the permitted grace window.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {isAdmin && (
            <div className="space-y-1">
              <Label className="text-[11px]">Staff</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger className="h-9 cursor-pointer">
                  <SelectValue placeholder="Select staff" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-[11px]">Date</Label>
            <FlatDatePicker date={date} onChange={setDate} placeholder="Select date" />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px]">Permitted Window (after office start)</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {LATE_PRESETS.map(({ mins, label }) => (
                <Button
                  key={mins}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPermittedMinutes(mins)}
                  className={cn(
                    "h-8 rounded-md text-[11px] font-bold transition-all cursor-pointer",
                    permittedMinutes === mins
                      ? "border-primary bg-primary/10 text-primary hover:bg-primary/15"
                      : "border-input hover:border-primary/40 text-muted-foreground"
                  )}
                >
                  {label}
                </Button>
              ))}
            </div>

            {isAdmin && (
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-1.5 rounded-md border border-dashed border-primary/30 bg-primary/5 px-2.5 py-1">
                  <Input
                    type="number"
                    min={1}
                    max={600}
                    value={permittedMinutes}
                    onChange={(e) => {
                      const v = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(v) && v > 0) setPermittedMinutes(v);
                    }}
                    className="h-7 border-0 bg-transparent shadow-none focus-visible:ring-0 text-xs font-mono font-bold p-0"
                    placeholder="e.g. 75"
                  />
                  <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold shrink-0">
                    min
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className="bg-primary/10 text-primary border-primary/30 text-[9px] font-bold shrink-0 px-2"
                >
                  Admin
                </Badge>
              </div>
            )}

            <p className="text-[10px] text-muted-foreground">
              Office starts at {officeStart} → grace until{" "}
              <span className="font-semibold text-foreground">
                {formatGraceUntil(officeStart, permittedMinutes)}
              </span>
            </p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="lp-reason" className="text-[11px]">
              Reason (optional)
            </Label>
            <Textarea
              id="lp-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Doctor appointment in the morning, bank visit"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="cursor-pointer">
              {submitting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              {isAdmin ? "Grant Permission" : "Submit Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AddHolidayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  onSaved: () => Promise<void>;
}

export function AddHolidayDialog({
  open,
  onOpenChange,
  today,
  onSaved,
}: AddHolidayDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [isRange, setIsRange] = useState(false);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [description, setDescription] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createHoliday({
      name,
      startDate,
      endDate: isRange ? endDate : null,
      description,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(`Added ${res.data.createdCount} holiday day(s).`);
    setName("");
    setDescription("");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl p-4 sm:p-5 gap-3">
        <DialogHeader className="space-y-1">
          <div className="mx-auto p-2 rounded-full bg-orange-500/10 w-fit">
            <CalendarDays className="h-4 w-4 text-orange-600 dark:text-orange-400" />
          </div>
          <DialogTitle className="text-base font-bold text-center">Add Company Holiday</DialogTitle>
          <DialogDescription className="text-center text-[11px] leading-snug">
            Schedule a public or company holiday (single day or multi-day range).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="hol-name" className="text-xs">
              Holiday Name
            </Label>
            <Input
              id="hol-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Eid-ul-Fitr, Victory Day"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/20 p-2.5">
            <span className="text-xs font-medium">Multi-day holiday range</span>
            <Switch checked={isRange} onCheckedChange={setIsRange} aria-label="Toggle holiday range" />
          </div>

          <div className={isRange ? "grid grid-cols-2 gap-3" : "space-y-1"}>
            <div className="space-y-1">
              <Label className="text-xs">{isRange ? "Start Date" : "Date"}</Label>
              <FlatDatePicker date={startDate} onChange={setStartDate} placeholder="Select start date" />
            </div>
            {isRange && (
              <div className="space-y-1">
                <Label className="text-xs">End Date</Label>
                <FlatDatePicker date={endDate} onChange={setEndDate} placeholder="Select end date" />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="hol-desc" className="text-xs">
              Description (Optional)
            </Label>
            <Input
              id="hol-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Office closed nationwide"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="cursor-pointer">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Plus className="h-4 w-4 mr-1.5" />
              )}
              Add Holiday
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
