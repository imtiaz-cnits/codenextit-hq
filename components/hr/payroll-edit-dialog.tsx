"use client";

import { useEffect, useMemo, useState } from "react";
import { DollarSign, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  createManualSalarySheet,
  markSalaryPaid,
  updateSalarySheet,
  type SerializedSalarySheet,
} from "@/app/actions/payroll";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, toLocalDateString } from "@/lib/format";

interface ManualPayslipSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  month: number;
  year: number;
  monthKey: string;
  employees: Array<{
    id: string;
    fullName: string;
    baseSalary: number;
    currency: string;
  }>;
  onSaved: () => Promise<void>;
}

export function ManualPayslipSheet({
  open,
  onOpenChange,
  month,
  year,
  monthKey,
  employees,
  onSaved,
}: ManualPayslipSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [baseSalary, setBaseSalary] = useState("0");
  const [transport, setTransport] = useState("0");
  const [medical, setMedical] = useState("0");
  const [mobile, setMobile] = useState("0");
  const [bonus, setBonus] = useState("0");
  const [other, setOther] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    const first = employees[0];
    setEmployeeId(first?.id ?? "");
    setBaseSalary(String(first?.baseSalary ?? 0));
    setTransport("0");
    setMedical("0");
    setMobile("0");
    setBonus("0");
    setOther("0");
    setDeductions("0");
    setNotes("");
  }, [open, employees]);

  const netPreview = useMemo(() => {
    const gross =
      (Number(baseSalary) || 0) +
      (Number(transport) || 0) +
      (Number(medical) || 0) +
      (Number(mobile) || 0) +
      (Number(bonus) || 0) +
      (Number(other) || 0);
    return Math.max(0, gross - (Number(deductions) || 0));
  }, [baseSalary, transport, medical, mobile, bonus, other, deductions]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!employeeId) {
      toast.error("Please select an employee.");
      return;
    }

    setSubmitting(true);
    const res = await createManualSalarySheet({
      employeeId,
      month,
      year,
      baseSalary: Number(baseSalary) || 0,
      allowances: {
        transport: Number(transport) || 0,
        medical: Number(medical) || 0,
        mobile: Number(mobile) || 0,
        bonus: Number(bonus) || 0,
        other: Number(other) || 0,
        notes,
        paymentMethod: "",
      },
      deductions: Number(deductions) || 0,
      status: "DRAFT",
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Salary sheet created.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-lg">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle>Add Manual Payslip · {monthKey}</SheetTitle>
            <SheetDescription>
              Create a custom salary sheet with allowances, bonuses, and deductions.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <Select
                value={employeeId}
                onValueChange={(v) => {
                  setEmployeeId(v);
                  const emp = employees.find((e) => e.id === v);
                  if (emp) setBaseSalary(String(emp.baseSalary));
                }}
              >
                <SelectTrigger className="cursor-pointer">
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ms-base">Base Salary</Label>
              <Input
                id="ms-base"
                type="number"
                min="0"
                step="0.01"
                required
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                placeholder="e.g. 40000"
              />
            </div>

            <div className="space-y-3 border-t pt-3">
              <h4 className="text-xs font-bold text-primary uppercase tracking-wider">Allowances</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ms-transport">Transport Allowance</Label>
                  <Input
                    id="ms-transport"
                    type="number"
                    min="0"
                    step="0.01"
                    value={transport}
                    onChange={(e) => setTransport(e.target.value)}
                    placeholder="e.g. 2000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ms-medical">Medical Allowance</Label>
                  <Input
                    id="ms-medical"
                    type="number"
                    min="0"
                    step="0.01"
                    value={medical}
                    onChange={(e) => setMedical(e.target.value)}
                    placeholder="e.g. 1500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ms-mobile">Mobile / Internet</Label>
                  <Input
                    id="ms-mobile"
                    type="number"
                    min="0"
                    step="0.01"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="e.g. 1000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ms-bonus">Bonus</Label>
                  <Input
                    id="ms-bonus"
                    type="number"
                    min="0"
                    step="0.01"
                    value={bonus}
                    onChange={(e) => setBonus(e.target.value)}
                    placeholder="e.g. 5000"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ms-other">Other Allowance</Label>
                <Input
                  id="ms-other"
                  type="number"
                  min="0"
                  step="0.01"
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  placeholder="e.g. 0"
                />
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <h4 className="text-xs font-bold text-destructive uppercase tracking-wider">
                Deductions
              </h4>
              <div className="space-y-1.5">
                <Label htmlFor="ms-deduct">Total Deductions</Label>
                <Input
                  id="ms-deduct"
                  type="number"
                  min="0"
                  step="0.01"
                  value={deductions}
                  onChange={(e) => setDeductions(e.target.value)}
                  placeholder="e.g. 0"
                />
              </div>
            </div>

            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex justify-between items-center text-sm">
              <span className="font-medium text-muted-foreground">Net Payable Preview</span>
              <span className="font-bold text-primary">{formatCurrency(netPreview, "BDT")}</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ms-notes">Notes</Label>
              <Textarea
                id="ms-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Festival bonus included, salary advance adjusted"
              />
            </div>
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter className="mt-0">
              <Button type="submit" disabled={submitting} className="w-full cursor-pointer">
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Create Salary Sheet
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

interface EditPayrollDialogProps {
  sheet: SerializedSalarySheet | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function EditPayrollDialog({ sheet, onClose, onSaved }: EditPayrollDialogProps) {
  const [saving, setSaving] = useState(false);
  const [baseSalary, setBaseSalary] = useState("0");
  const [transport, setTransport] = useState("0");
  const [medical, setMedical] = useState("0");
  const [mobile, setMobile] = useState("0");
  const [bonus, setBonus] = useState("0");
  const [other, setOther] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "APPROVED">("DRAFT");

  useEffect(() => {
    if (!sheet) return;
    setBaseSalary(String(sheet.baseSalary));
    setTransport(String(sheet.allowances.transport));
    setMedical(String(sheet.allowances.medical));
    setMobile(String(sheet.allowances.mobile));
    setBonus(String(sheet.allowances.bonus));
    setOther(String(sheet.allowances.other));
    setDeductions(String(sheet.deductions));
    setNotes(sheet.allowances.notes);
    setStatus(sheet.status === "APPROVED" ? "APPROVED" : "DRAFT");
  }, [sheet]);

  const netPreview = useMemo(() => {
    const gross =
      (Number(baseSalary) || 0) +
      (Number(transport) || 0) +
      (Number(medical) || 0) +
      (Number(mobile) || 0) +
      (Number(bonus) || 0) +
      (Number(other) || 0);
    return Math.max(0, gross - (Number(deductions) || 0));
  }, [baseSalary, transport, medical, mobile, bonus, other, deductions]);

  if (!sheet) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!sheet) return;
    setSaving(true);
    const res = await updateSalarySheet({
      id: sheet.id,
      baseSalary: Number(baseSalary) || 0,
      allowances: {
        transport: Number(transport) || 0,
        medical: Number(medical) || 0,
        mobile: Number(mobile) || 0,
        bonus: Number(bonus) || 0,
        other: Number(other) || 0,
        notes,
        paymentMethod: sheet.allowances.paymentMethod,
      },
      deductions: Number(deductions) || 0,
      status,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Salary sheet updated.");
    onClose();
    await onSaved();
  }

  return (
    <Dialog open={Boolean(sheet)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl p-5 space-y-3">
        <DialogHeader>
          <DialogTitle>Edit Salary Sheet · {sheet.employeeName}</DialogTitle>
          <DialogDescription>
            Adjust allowances, bonuses, or deductions for {sheet.month} before payout.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Base Salary</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                placeholder="e.g. 40000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Bonus</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={bonus}
                onChange={(e) => setBonus(e.target.value)}
                placeholder="e.g. 5000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Transport</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={transport}
                onChange={(e) => setTransport(e.target.value)}
                placeholder="e.g. 2000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Medical</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={medical}
                onChange={(e) => setMedical(e.target.value)}
                placeholder="e.g. 1500"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Mobile / Internet</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="e.g. 1000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Other Allowance</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={other}
                onChange={(e) => setOther(e.target.value)}
                placeholder="e.g. 0"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Deductions</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                placeholder="e.g. 0"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "DRAFT" | "APPROVED")}>
                <SelectTrigger className="cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Overtime bonus added, late deduction applied"
            />
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 flex justify-between items-center text-sm">
            <span className="text-muted-foreground">Updated Net Payable</span>
            <span className="font-bold text-primary">
              {formatCurrency(netPreview, sheet.currency)}
            </span>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="cursor-pointer">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Adjustments
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface MarkPaidDialogProps {
  sheet: SerializedSalarySheet | null;
  onClose: () => void;
  onPaid: () => Promise<void>;
}

export function MarkPaidDialog({ sheet, onClose, onPaid }: MarkPaidDialogProps) {
  const [paying, setPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<
    "BANK_TRANSFER" | "BKASH" | "NAGAD" | "CASH" | "OTHER"
  >("BANK_TRANSFER");
  const [paidAt, setPaidAt] = useState(() => toLocalDateString());
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!sheet) return;
    setPaymentMethod("BANK_TRANSFER");
    setPaidAt(toLocalDateString());
    setNotes("");
  }, [sheet]);

  if (!sheet) return null;

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!sheet) return;
    setPaying(true);
    const res = await markSalaryPaid({
      sheetId: sheet.id,
      paymentMethod,
      paidAt: paidAt || toLocalDateString(),
      notes,
    });
    setPaying(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(
      res.data.ledgerPosted
        ? "Salary marked PAID and expense posted to Transactions Ledger."
        : "Salary marked PAID."
    );
    onClose();
    await onPaid();
  }

  return (
    <Dialog open={Boolean(sheet)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md rounded-2xl p-5 space-y-3">
        <DialogHeader>
          <DialogTitle>Disburse Salary · {sheet.employeeName}</DialogTitle>
          <DialogDescription>
            Net Payable: <strong>{formatCurrency(sheet.netPayable, sheet.currency)}</strong> for{" "}
            {sheet.month}. This atomically marks the sheet PAID and posts a salary expense to the ledger.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Payment Method</Label>
              <Select
                value={paymentMethod}
                onValueChange={(v) => setPaymentMethod(v as typeof paymentMethod)}
              >
                <SelectTrigger className="cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="BKASH">bKash</SelectItem>
                  <SelectItem value="NAGAD">Nagad</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Payment Date</Label>
              <FlatDatePicker date={paidAt} onChange={setPaidAt} placeholder="Select payment date" />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-notes" className="text-xs">
              Payment Reference / Note (Optional)
            </Label>
            <Input
              id="pay-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. City Bank NPSB Ref #89214"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
              Cancel
            </Button>
            <Button type="submit" disabled={paying} className="cursor-pointer">
              {paying ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <DollarSign className="h-4 w-4 mr-1.5" />
              )}
              Confirm Payout
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
