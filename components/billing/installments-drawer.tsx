"use client";

import { useState } from "react";
import { Calendar, CheckCircle2, FileText, Flag, Loader2, Plus, Receipt } from "lucide-react";
import { toast } from "sonner";
import type { InstallmentTrigger } from "@prisma/client";
import {
  addProjectInstallment,
  generateInstallmentInvoiceNow,
  type SerializedClientService,
} from "@/app/actions/billing-services";
import { Badge } from "@/components/ui/badge";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface InstallmentsDrawerProps {
  service: SerializedClientService | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}

function installmentStatusBadge(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "INVOICED":
      return "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30";
    case "CANCELLED":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    default:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
  }
}

export function InstallmentsDrawer({
  service,
  open,
  onOpenChange,
  onUpdated,
}: InstallmentsDrawerProps) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [triggerType, setTriggerType] = useState<InstallmentTrigger>("MILESTONE");
  const [dueDate, setDueDate] = useState("");
  const [adding, setAdding] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const handleGenerateInvoice = async (installmentId: string) => {
    setGeneratingId(installmentId);
    try {
      const res = await generateInstallmentInvoiceNow(installmentId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.created
          ? `Invoice ${res.data.invoice.invoiceNumber} generated.`
          : `Invoice ${res.data.invoice.invoiceNumber} already exists.`
      );
      onUpdated();
    } finally {
      setGeneratingId(null);
    }
  };

  const handleAddInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) return;

    const parsedAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Provide a valid installment title and amount.");
      return;
    }

    setAdding(true);
    try {
      const res = await addProjectInstallment({
        serviceId: service.id,
        title: title.trim(),
        amount: parsedAmount,
        triggerType,
        dueDate: triggerType === "DATE" && dueDate ? dueDate : null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Installment added to schedule.");
      setTitle("");
      setAmount("");
      setDueDate("");
      onUpdated();
    } finally {
      setAdding(false);
    }
  };

  const paidCount = service?.installments.filter((i) => i.status === "PAID").length ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>Installment Schedule</SheetTitle>
            <SheetDescription>
              {service
                ? `${service.name} (${service.clientName}) · ${paidCount}/${service.installments.length} Paid`
                : "Manage milestone and scheduled installments."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleAddInstallment}>
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            {/* Existing Installment Timeline */}
            <div className="space-y-2.5">
              {!service || service.installments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  No installments configured yet. Add one below.
                </div>
              ) : (
                service.installments.map((inst) => (
                  <div
                    key={inst.id}
                    className="rounded-xl border border-border/50 bg-card/45 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          #{inst.sequenceNo} · {inst.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            {inst.triggerType === "DATE" ? (
                              <Calendar className="h-3 w-3" />
                            ) : (
                              <Flag className="h-3 w-3" />
                            )}
                            {inst.triggerType}
                          </span>
                          {inst.dueDate && <span>Due: {formatDate(inst.dueDate)}</span>}
                          {inst.invoiceNumber && (
                            <span className="font-mono text-foreground">
                              {inst.invoiceNumber}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-mono text-sm font-bold">
                          {formatCurrency(inst.amount, service.currency)}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", installmentStatusBadge(inst.status))}
                        >
                          {inst.status}
                        </Badge>
                      </div>
                    </div>

                    {inst.status === "PENDING" && (
                      <div className="pt-1.5 border-t border-border/40 flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs cursor-pointer"
                          disabled={generatingId === inst.id}
                          onClick={() => void handleGenerateInvoice(inst.id)}
                        >
                          {generatingId === inst.id ? (
                            <>
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Receipt className="mr-1.5 h-3.5 w-3.5" />
                              Generate Milestone Invoice
                            </>
                          )}
                        </Button>
                      </div>
                    )}

                    {inst.status === "PAID" && (
                      <div className="pt-1 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Settled via verified payment
                      </div>
                    )}
                    {inst.status === "INVOICED" && (
                      <div className="pt-1 text-[11px] text-blue-600 dark:text-blue-400 flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" /> Awaiting invoice payment
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Add New Installment Section */}
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5 text-primary" /> Add New Installment
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-inst-title">Title *</Label>
                  <Input
                    id="new-inst-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. UAT Delivery 30%"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-inst-amount">Amount ({service?.currency ?? "BDT"}) *</Label>
                  <Input
                    id="new-inst-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 15000"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-inst-trigger">Trigger Type</Label>
                  <Select
                    value={triggerType}
                    onValueChange={(v) => setTriggerType(v as InstallmentTrigger)}
                  >
                    <SelectTrigger id="new-inst-trigger">
                      <SelectValue placeholder="Trigger type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MILESTONE">Manual Milestone</SelectItem>
                      <SelectItem value="DATE">Scheduled Date</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {triggerType === "DATE" && (
                  <div className="space-y-1.5">
                    <Label>Due Date</Label>
                    <FlatDatePicker
                      date={dueDate}
                      onChange={setDueDate}
                      placeholder="Select due date"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full cursor-pointer" disabled={adding}>
                {adding ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Adding Installment...
                  </>
                ) : (
                  "Add Installment to Schedule"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
