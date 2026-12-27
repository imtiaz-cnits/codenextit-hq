"use client";

import { useEffect, useMemo, useState } from "react";
import type { EmployeeStatus, EmploymentType } from "@prisma/client";
import { Briefcase, Clock, Loader2, Plus, Save, UserCircle } from "lucide-react";
import { toast } from "sonner";
import {
  createEmployee,
  updateEmployee,
  type SerializedEmployee,
} from "@/app/actions/team";
import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toLocalDateString } from "@/lib/format";

const DEFAULT_DEPARTMENTS = ["Engineering", "Design", "SEO", "Marketing", "Operations", "Management"];

interface EmployeeFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedEmployee | null;
  allEmployees: SerializedEmployee[];
  availableUsers: Array<{
    id: string;
    name: string;
    email: string;
    linkedEmployeeId: string | null;
  }>;
  onSaved: () => Promise<void>;
}

export function EmployeeFormSheet({
  open,
  onOpenChange,
  editing,
  allEmployees,
  availableUsers,
  onSaved,
}: EmployeeFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [userId, setUserId] = useState("none");
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [newDeptName, setNewDeptName] = useState("");
  const [phone, setPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [joinedAt, setJoinedAt] = useState(() => toLocalDateString());
  const [baseSalary, setBaseSalary] = useState("0");
  const [currency, setCurrency] = useState("BDT");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("FULL_TIME");
  const [status, setStatus] = useState<EmployeeStatus>("ACTIVE");
  const [officeStart, setOfficeStart] = useState("");
  const [officeEnd, setOfficeEnd] = useState("");
  const [attendanceEnabled, setAttendanceEnabled] = useState(true);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setUserId(editing.userId ?? "none");
      setEmployeeCode(editing.employeeCode ?? "");
      setFullName(editing.fullName);
      setEmail(editing.email ?? "");
      setDesignation(editing.designation ?? "");
      setDepartment(editing.department);
      setNewDeptName("");
      setPhone(editing.phone ?? "");
      setBloodGroup(editing.bloodGroup ?? "");
      setEmergencyContact(editing.emergencyContact ?? "");
      setJoinedAt(editing.joinedAt);
      setBaseSalary(String(editing.baseSalary ?? 0));
      setCurrency(editing.currency);
      setEmploymentType(editing.employmentType);
      setStatus(editing.status);
      setOfficeStart(editing.officeStart ?? "");
      setOfficeEnd(editing.officeEnd ?? "");
      setAttendanceEnabled(editing.attendanceEnabled);
      setNotes(editing.notes ?? "");
    } else {
      setUserId("none");
      setEmployeeCode("");
      setFullName("");
      setEmail("");
      setDesignation("");
      setDepartment("Engineering");
      setNewDeptName("");
      setPhone("");
      setBloodGroup("");
      setEmergencyContact("");
      setJoinedAt(toLocalDateString());
      setBaseSalary("0");
      setCurrency("BDT");
      setEmploymentType("FULL_TIME");
      setStatus("ACTIVE");
      setOfficeStart("");
      setOfficeEnd("");
      setAttendanceEnabled(true);
      setNotes("");
    }
  }, [open, editing]);

  const customDepartments = useMemo(() => {
    const defaults = new Set(DEFAULT_DEPARTMENTS);
    return Array.from(
      new Set(
        allEmployees
          .map((e) => e.department)
          .filter((d) => d && !defaults.has(d))
      )
    );
  }, [allEmployees]);

  const selectableUsers = useMemo(
    () =>
      availableUsers.filter(
        (u) => !u.linkedEmployeeId || u.linkedEmployeeId === editing?.id
      ),
    [availableUsers, editing]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    let finalDept = department;
    if (department === "create_new") {
      if (!newDeptName.trim()) {
        toast.error("Please enter a department name.");
        return;
      }
      finalDept = newDeptName.trim();
    }

    setSubmitting(true);
    const payload = {
      userId: userId === "none" ? null : userId,
      employeeCode,
      fullName,
      email,
      designation,
      department: finalDept,
      phone,
      bloodGroup,
      emergencyContact,
      joinedAt: joinedAt || toLocalDateString(),
      baseSalary: Number(baseSalary) || 0,
      currency,
      employmentType,
      status,
      officeStart: officeStart || null,
      officeEnd: officeEnd || null,
      attendanceEnabled,
      notes,
    };

    const res = editing
      ? await updateEmployee({ id: editing.id, ...payload })
      : await createEmployee(payload);
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editing ? "Employee record updated." : "Employee added to directory.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? `Edit ${editing.fullName}` : "Add Team Member"}</SheetTitle>
            <SheetDescription>
              Manage HR profile, linked Better Auth account, schedule, and compensation.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<UserCircle />} title="Employee Identity">
              <div className="space-y-1.5">
                <Label>Link to Login Account (Optional)</Label>
                <Select
                  value={userId}
                  onValueChange={(v) => {
                    setUserId(v);
                    const found = availableUsers.find((u) => u.id === v);
                    if (found && !editing) {
                      if (!fullName) setFullName(found.name);
                      if (!email) setEmail(found.email);
                    }
                  }}
                >
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue placeholder="Select user account" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No linked user account</SelectItem>
                    {selectableUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-name">Full Name</Label>
                  <Input
                    id="emp-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tanvir Rahman"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emp-code">Employee Code</Label>
                  <Input
                    id="emp-code"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="e.g. CNIT-007"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-email">Email Address</Label>
                  <Input
                    id="emp-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. tanvir@codenextit.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emp-phone">Phone Number</Label>
                  <Input
                    id="emp-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +880 17XX-XXXXXX"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Briefcase />} title="Role & Compensation">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-designation">Designation</Label>
                  <Input
                    id="emp-designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Full-Stack Developer"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Department</Label>
                  <Select value={department} onValueChange={setDepartment}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Choose department" />
                    </SelectTrigger>
                    <SelectContent>
                      {[...DEFAULT_DEPARTMENTS, ...customDepartments].map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Department...
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {department === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="emp-new-dept">New Department Name</Label>
                  <Input
                    id="emp-new-dept"
                    required
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="e.g. Quality Assurance, Mobile Apps"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Employment Type</Label>
                  <Select
                    value={employmentType}
                    onValueChange={(v) => setEmploymentType(v as EmploymentType)}
                  >
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FULL_TIME">Full Time</SelectItem>
                      <SelectItem value="PART_TIME">Part Time</SelectItem>
                      <SelectItem value="CONTRACTOR">Contractor</SelectItem>
                      <SelectItem value="INTERN">Intern</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as EmployeeStatus)}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="ON_LEAVE">On Leave</SelectItem>
                      <SelectItem value="DISABLED">Disabled</SelectItem>
                      <SelectItem value="TERMINATED">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-salary">Base Monthly Salary</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
                      {currency === "USD" ? "$" : "৳"}
                    </span>
                    <Input
                      id="emp-salary"
                      type="number"
                      min="0"
                      step="0.01"
                      value={baseSalary}
                      onChange={(e) => setBaseSalary(e.target.value)}
                      placeholder="e.g. 45000"
                      className="pl-7"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Currency</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BDT">BDT (৳)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Joining Date</Label>
                  <FlatDatePicker date={joinedAt} onChange={setJoinedAt} placeholder="Select join date" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emp-blood">Blood Group</Label>
                  <Input
                    id="emp-blood"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    placeholder="e.g. O+"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Clock />} title="Schedule & Notes">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 bg-slate-50/70 dark:bg-white/[0.03] rounded-xl border border-slate-200/80 dark:border-white/10">
                <div className="space-y-1.5">
                  <Label>Custom Office Start (Optional)</Label>
                  <FlatTimePicker
                    value={officeStart}
                    onChange={setOfficeStart}
                    placeholder="Default workspace start"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Custom Office End (Optional)</Label>
                  <FlatTimePicker
                    value={officeEnd}
                    onChange={setOfficeEnd}
                    placeholder="Default workspace end"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-emergency">Emergency Contact</Label>
                <Input
                  id="emp-emergency"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="e.g. Guardian Name (+880 18XX-XXXXXX)"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <div>
                  <div className="text-sm font-medium">Attendance Tracking Enabled</div>
                  <div className="text-xs text-muted-foreground">
                    Include this team member in the daily attendance roster.
                  </div>
                </div>
                <Switch
                  checked={attendanceEnabled}
                  onCheckedChange={setAttendanceEnabled}
                  aria-label="Toggle attendance tracking"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-notes">Notes</Label>
                <Textarea
                  id="emp-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Probation ends June 2027, remote Fridays..."
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter className="mt-0">
              <Button type="submit" disabled={submitting} className="w-full cursor-pointer">
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : editing ? (
                  <Save className="h-4 w-4 mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                {editing ? "Save Employee Changes" : "Add Employee"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
