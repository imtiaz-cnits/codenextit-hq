"use client";

import { useEffect, useMemo, useState } from "react";
import type { AgreementStatus } from "@prisma/client";
import { CalendarClock, FileSignature, ListChecks, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createAgreement,
  updateAgreement,
  type AgreementInstallment,
  type SerializedAgreement,
} from "@/app/actions/agreements";
import { Button } from "@/components/ui/button";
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
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { toLocalDateString } from "@/lib/format";

interface DraftInstallment {
  label: string;
  amount: string;
  dueDate: string;
  status: "pending" | "paid";
}

interface AgreementFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedAgreement | null;
  clients: Array<{ id: string; companyName: string }>;
  projects: Array<{ id: string; name: string; clientId: string | null }>;
  onSaved: () => Promise<void>;
}

export function AgreementFormSheet({
  open,
  onOpenChange,
  editing,
  clients,
  projects,
  onSaved,
}: AgreementFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [clientId, setClientId] = useState("");
  const [projectId, setProjectId] = useState("none");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<AgreementStatus>("DRAFT");
  const [setupFee, setSetupFee] = useState("0");
  const [advancePercentage, setAdvancePercentage] = useState("0");
  const [maintenanceFee, setMaintenanceFee] = useState("0");
  const [maintenanceBillingDay, setMaintenanceBillingDay] = useState("1");
  const [startDate, setStartDate] = useState(() => toLocalDateString());
  const [endDate, setEndDate] = useState("");
  const [installments, setInstallments] = useState<DraftInstallment[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setClientId(editing.clientId);
      setProjectId(editing.projectId ?? "none");
      setTitle(editing.title);
      setStatus(editing.status);
      setSetupFee(String(editing.setupFee));
      setAdvancePercentage(String(editing.advancePercentage));
      setMaintenanceFee(String(editing.maintenanceFee));
      setMaintenanceBillingDay(String(editing.maintenanceBillingDay));
      setStartDate(editing.startDate);
      setEndDate(editing.endDate ?? "");
      setInstallments(
        editing.customInstallments.map((inst: AgreementInstallment) => ({
          label: inst.label,
          amount: String(inst.amount),
          dueDate: inst.dueDate || toLocalDateString(),
          status: inst.status,
        }))
      );
    } else {
      setClientId(clients[0]?.id ?? "");
      setProjectId("none");
      setTitle("");
      setStatus("DRAFT");
      setSetupFee("0");
      setAdvancePercentage("50");
      setMaintenanceFee("0");
      setMaintenanceBillingDay("1");
      setStartDate(toLocalDateString());
      setEndDate("");
      setInstallments([]);
    }
  }, [open, editing, clients]);

  const filteredProjects = useMemo(
    () => (clientId ? projects.filter((p) => p.clientId === clientId) : projects),
    [clientId, projects]
  );

  function addInstallment() {
    setInstallments((prev) => [
      ...prev,
      {
        label: `Installment #${prev.length + 1}`,
        amount: "",
        dueDate: toLocalDateString(),
        status: "pending",
      },
    ]);
  }

  function updateInstallment(idx: number, patch: Partial<DraftInstallment>) {
    setInstallments((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  function removeInstallment(idx: number) {
    setInstallments((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clientId) {
      toast.error("Please select a client.");
      return;
    }

    const cleanedInstallments = installments
      .map((inst) => ({
        label: inst.label.trim(),
        amount: Number(inst.amount) || 0,
        dueDate: inst.dueDate || toLocalDateString(),
        status: inst.status,
      }))
      .filter((inst) => inst.label.length > 0);

    setSubmitting(true);
    const payload = {
      clientId,
      projectId: projectId === "none" ? null : projectId,
      title,
      status,
      setupFee: Number(setupFee) || 0,
      advancePercentage: Number(advancePercentage) || 0,
      maintenanceFee: Number(maintenanceFee) || 0,
      maintenanceBillingDay: Math.min(31, Math.max(1, Number(maintenanceBillingDay) || 1)),
      startDate: startDate || toLocalDateString(),
      endDate: endDate || null,
      customInstallments: cleanedInstallments,
    };

    const res = editing
      ? await updateAgreement({ id: editing.id, ...payload })
      : await createAgreement(payload);
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editing ? "Agreement updated." : "Agreement created.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Agreement" : "New Client Agreement"}</SheetTitle>
            <SheetDescription>
              Define setup fees, advance percentage, recurring maintenance, and milestone installments.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<FileSignature />} title="Agreement Identity">
              <div className="space-y-1.5">
                <Label htmlFor="ag-title">Agreement Title</Label>
                <Input
                  id="ag-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Annual Software Retainer & ERP Setup"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Client</Label>
                  <Select
                    value={clientId}
                    onValueChange={(v) => {
                      setClientId(v);
                      setProjectId("none");
                    }}
                  >
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Linked Project (Optional)</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select project" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No linked project</SelectItem>
                      {filteredProjects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as AgreementStatus)}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="COMPLETED">Completed</SelectItem>
                      <SelectItem value="TERMINATED">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ag-billing-day">Maintenance Billing Day (1–31)</Label>
                  <Input
                    id="ag-billing-day"
                    type="number"
                    min={1}
                    max={31}
                    value={maintenanceBillingDay}
                    onChange={(e) => setMaintenanceBillingDay(e.target.value)}
                    placeholder="e.g. 5"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<CalendarClock />} title="Commercial Terms & Dates">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="ag-setup">Setup Fee (BDT)</Label>
                  <Input
                    id="ag-setup"
                    type="number"
                    min="0"
                    step="0.01"
                    value={setupFee}
                    onChange={(e) => setSetupFee(e.target.value)}
                    placeholder="e.g. 120000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ag-advance">Advance (%)</Label>
                  <Input
                    id="ag-advance"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={advancePercentage}
                    onChange={(e) => setAdvancePercentage(e.target.value)}
                    placeholder="e.g. 50"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ag-maint">Monthly Maintenance Fee (BDT)</Label>
                <Input
                  id="ag-maint"
                  type="number"
                  min="0"
                  step="0.01"
                  value={maintenanceFee}
                  onChange={(e) => setMaintenanceFee(e.target.value)}
                  placeholder="e.g. 10000"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Start Date</Label>
                  <FlatDatePicker date={startDate} onChange={setStartDate} placeholder="Contract start date" />
                </div>
                <div className="space-y-1.5">
                  <Label>End Date (Optional)</Label>
                  <FlatDatePicker date={endDate} onChange={setEndDate} placeholder="Contract end date" />
                </div>
              </div>
            </SheetSectionCard>

            {/* Custom Installments */}
            <SheetSectionCard
              icon={<ListChecks />}
              title="Custom Milestone Installments"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addInstallment}
                  className="h-7 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Milestone
                </Button>
              }
            >

              {installments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No custom installments configured yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {installments.map((inst, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border/50 bg-muted/20 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <Input
                          required
                          value={inst.label}
                          onChange={(e) => updateInstallment(idx, { label: e.target.value })}
                          placeholder="e.g. Phase 1 Delivery Milestone"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => removeInstallment(idx)}
                          className="h-9 w-9 text-destructive shrink-0 cursor-pointer"
                          aria-label="Remove installment"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={inst.amount}
                          onChange={(e) => updateInstallment(idx, { amount: e.target.value })}
                          placeholder="Amount (BDT)"
                        />
                        <Select
                          value={inst.status}
                          onValueChange={(v) =>
                            updateInstallment(idx, { status: v as "pending" | "paid" })
                          }
                        >
                          <SelectTrigger className="cursor-pointer">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="paid">Paid</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <FlatDatePicker
                        date={inst.dueDate}
                        onChange={(d) => updateInstallment(idx, { dueDate: d })}
                        placeholder="Milestone due date"
                      />
                    </div>
                  ))}
                </div>
              )}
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
                {editing ? "Save Agreement Changes" : "Create Agreement"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
