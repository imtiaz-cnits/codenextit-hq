"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CreditCard, ListOrdered, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { BillingCycle, BillingType, ServiceStatus } from "@prisma/client";
import {
  createClientService,
  updateClientService,
  type SerializedClientService,
} from "@/app/actions/billing-services";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import {
  createDraftInstallmentRow,
  InstallmentScheduleBuilder,
  type DraftInstallmentRow,
} from "./installment-schedule-builder";

const DEFAULT_SERVICE_TYPES = [
  "software_saas",
  "custom_dev",
  "domain_hosting",
  "maintenance",
  "seo_retainer",
] as const;

export interface ClientOption {
  id: string;
  name: string;
  companyName: string;
  currency: string;
}

interface ServiceFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: ClientOption[];
  existingServiceTypes: string[];
  editingService: SerializedClientService | null;
  onSaved: () => void;
}

export function ServiceFormSheet({
  open,
  onOpenChange,
  clients,
  existingServiceTypes,
  editingService,
  onSaved,
}: ServiceFormSheetProps) {
  const [clientId, setClientId] = useState("");
  const [name, setName] = useState("");
  const [serviceType, setServiceType] = useState("software_saas");
  const [newServiceType, setNewServiceType] = useState("");
  const [billingType, setBillingType] = useState<BillingType>("RECURRING");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("MONTHLY");
  const [currency, setCurrency] = useState("BDT");
  const [amount, setAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [nextBillingDate, setNextBillingDate] = useState("");
  const [autoInvoiceDaysBefore, setAutoInvoiceDaysBefore] = useState("5");
  const [graceDays, setGraceDays] = useState("5");
  const [autoSuspendEnabled, setAutoSuspendEnabled] = useState(true);
  const [status, setStatus] = useState<ServiceStatus>("ACTIVE");
  const [installments, setInstallments] = useState<DraftInstallmentRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const customServiceTypes = useMemo(() => {
    const defaults = new Set<string>(DEFAULT_SERVICE_TYPES);
    const unique = new Set<string>();
    for (const t of existingServiceTypes) {
      const normalized = t.trim().toLowerCase();
      if (normalized && !defaults.has(normalized)) unique.add(normalized);
    }
    return Array.from(unique).sort();
  }, [existingServiceTypes]);

  useEffect(() => {
    if (!open) return;
    const today = toLocalDateString(new Date());
    if (editingService) {
      setClientId(editingService.clientId);
      setName(editingService.name);
      setServiceType(editingService.serviceType.toLowerCase());
      setNewServiceType("");
      setBillingType(editingService.billingType);
      setBillingCycle(editingService.billingCycle ?? "MONTHLY");
      setCurrency("BDT");
      setAmount(String(editingService.amount));
      setStartDate(editingService.startDate);
      setNextBillingDate(editingService.nextBillingDate ?? "");
      setAutoInvoiceDaysBefore(String(editingService.autoInvoiceDaysBefore));
      setGraceDays(String(editingService.graceDays));
      setAutoSuspendEnabled(editingService.autoSuspendEnabled);
      setStatus(editingService.status);
      setInstallments([]);
    } else {
      setClientId(clients[0]?.id ?? "");
      setName("");
      setServiceType("software_saas");
      setNewServiceType("");
      setBillingType("RECURRING");
      setBillingCycle("MONTHLY");
      setCurrency("BDT");
      setAmount("");
      setStartDate(today);
      setNextBillingDate(today);
      setAutoInvoiceDaysBefore("5");
      setGraceDays("5");
      setAutoSuspendEnabled(true);
      setStatus("ACTIVE");
      setInstallments([createDraftInstallmentRow(0), createDraftInstallmentRow(1)]);
    }
  }, [open, editingService, clients]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let finalServiceType = serviceType;
    if (serviceType === "create_new") {
      const trimmed = newServiceType.trim();
      if (!trimmed) {
        toast.error("Please enter a custom service type name.");
        return;
      }
      finalServiceType = trimmed.toLowerCase().replace(/\s+/g, "_");
    }

    if (!editingService && !clientId) {
      toast.error("Please select a client.");
      return;
    }
    if (!startDate) {
      toast.error("Please select a start date.");
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Please enter a valid positive amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = editingService
        ? await updateClientService({
            id: editingService.id,
            name,
            serviceType: finalServiceType,
            billingCycle: billingType === "RECURRING" ? billingCycle : null,
            currency,
            amount: parsedAmount,
            nextBillingDate: billingType === "RECURRING" ? nextBillingDate || null : null,
            autoInvoiceDaysBefore: Number(autoInvoiceDaysBefore) || 0,
            graceDays: Number(graceDays) || 0,
            autoSuspendEnabled,
            status,
          })
        : await createClientService({
            clientId,
            name,
            serviceType: finalServiceType,
            billingType,
            billingCycle: billingType === "RECURRING" ? billingCycle : null,
            currency,
            amount: parsedAmount,
            startDate,
            nextBillingDate: billingType === "RECURRING" ? nextBillingDate || startDate : null,
            autoInvoiceDaysBefore: Number(autoInvoiceDaysBefore) || 0,
            graceDays: Number(graceDays) || 0,
            autoSuspendEnabled,
            installments:
              billingType === "INSTALLMENT"
                ? installments
                    .filter((r) => r.title.trim() && Number(r.amount) > 0)
                    .map((r) => ({
                      title: r.title.trim(),
                      amount: Number(r.amount),
                      triggerType: r.triggerType,
                      dueDate: r.triggerType === "DATE" && r.dueDate ? r.dueDate : null,
                    }))
                : undefined,
          });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editingService ? "Service updated." : "Service created.");
      onOpenChange(false);
      onSaved();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>
              {editingService ? "Edit Billing Service" : "Create Billing Service"}
            </SheetTitle>
            <SheetDescription>
              Configure recurring subscriptions, milestone installments, and kill-switch rules.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<CreditCard />} title="Service Identity">
              <div className="space-y-1.5">
                <Label htmlFor="svc-client">Client *</Label>
                <Select
                  value={clientId}
                  onValueChange={setClientId}
                  disabled={Boolean(editingService)}
                >
                  <SelectTrigger id="svc-client">
                    <SelectValue placeholder="Select a client account" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="svc-name">Service Name *</Label>
                <Input
                  id="svc-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. MACS School ERP — Monthly License"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="svc-type">Service Type</Label>
                  <Select value={serviceType} onValueChange={setServiceType}>
                    <SelectTrigger id="svc-type" className="capitalize">
                      <SelectValue placeholder="Select service type" />
                    </SelectTrigger>
                    <SelectContent>
                      {DEFAULT_SERVICE_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="capitalize">
                          {t.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      {customServiceTypes.map((t) => (
                        <SelectItem key={t} value={t} className="capitalize">
                          {t.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Type...
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-billing-type">Billing Model</Label>
                  <Select
                    value={billingType}
                    onValueChange={(v) => setBillingType(v as BillingType)}
                    disabled={Boolean(editingService)}
                  >
                    <SelectTrigger id="svc-billing-type">
                      <SelectValue placeholder="Select billing type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RECURRING">Recurring Subscription</SelectItem>
                      <SelectItem value="INSTALLMENT">Installment Plan</SelectItem>
                      <SelectItem value="ONE_TIME">One-Time Project</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {serviceType === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="svc-custom-type">Custom Service Type</Label>
                  <Input
                    id="svc-custom-type"
                    value={newServiceType}
                    onChange={(e) => setNewServiceType(e.target.value)}
                    placeholder="e.g. Cloud Backup Retainer"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="svc-currency">Currency</Label>
                  <Input
                    id="svc-currency"
                    value="BDT (৳)"
                    readOnly
                    disabled
                    placeholder="BDT (৳)"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-amount">Amount *</Label>
                  <Input
                    id="svc-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 15000"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<CalendarClock />} title="Schedule & Kill-Switch">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Start Date *</Label>
                  <FlatDatePicker
                    date={startDate}
                    onChange={setStartDate}
                    placeholder="Select start date"
                  />
                </div>
                {billingType === "RECURRING" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="svc-cycle">Billing Cycle</Label>
                    <Select
                      value={billingCycle}
                      onValueChange={(v) => setBillingCycle(v as BillingCycle)}
                    >
                      <SelectTrigger id="svc-cycle">
                        <SelectValue placeholder="Select cycle" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MONTHLY">Monthly</SelectItem>
                        <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                        <SelectItem value="HALF_YEARLY">Half-Yearly</SelectItem>
                        <SelectItem value="YEARLY">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {billingType === "RECURRING" && (
                <div className="space-y-1.5">
                  <Label>Next Billing Date</Label>
                  <FlatDatePicker
                    date={nextBillingDate}
                    onChange={setNextBillingDate}
                    placeholder="Select next billing date"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Set any custom due date per client (e.g. 5th, 10th, 15th, or 20th). The
                    reminder, modal, and auto-lock schedule adapts automatically to that date +
                    Grace Days.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="svc-auto-days">Auto-Invoice Days Before</Label>
                  <Input
                    id="svc-auto-days"
                    type="number"
                    min="0"
                    max="60"
                    value={autoInvoiceDaysBefore}
                    onChange={(e) => setAutoInvoiceDaysBefore(e.target.value)}
                    placeholder="e.g. 5"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="svc-grace-days">Grace Days Before Lock</Label>
                  <Input
                    id="svc-grace-days"
                    type="number"
                    min="0"
                    max="90"
                    value={graceDays}
                    onChange={(e) => setGraceDays(e.target.value)}
                    placeholder="e.g. 5"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <div className="space-y-0.5 pr-3">
                  <Label htmlFor="svc-auto-suspend" className="text-sm font-medium">
                    Auto-Suspend Kill-Switch
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Lock linked software instance automatically after grace days expire.
                  </p>
                </div>
                <Switch
                  id="svc-auto-suspend"
                  checked={autoSuspendEnabled}
                  onCheckedChange={setAutoSuspendEnabled}
                />
              </div>

              {editingService && (
                <div className="space-y-1.5">
                  <Label htmlFor="svc-status">Service Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as ServiceStatus)}>
                    <SelectTrigger id="svc-status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="PAUSED">Paused</SelectItem>
                      <SelectItem value="COMPLETED">Completed</SelectItem>
                      <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </SheetSectionCard>

            {!editingService && billingType === "INSTALLMENT" && (
              <SheetSectionCard icon={<ListOrdered />} title="Installment Schedule">
                <InstallmentScheduleBuilder
                  rows={installments}
                  currency={currency}
                  targetAmount={Number(amount) || 0}
                  onChange={setInstallments}
                />
              </SheetSectionCard>
            )}
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full cursor-pointer" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingService ? (
                  "Save Service Changes"
                ) : (
                  "Create Service"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
