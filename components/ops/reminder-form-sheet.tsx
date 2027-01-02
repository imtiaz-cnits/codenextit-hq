"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, CalendarClock, Link2, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  createReminder,
  updateReminder,
  type SerializedReminder,
} from "@/app/actions/reminders";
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

const DEFAULT_CATEGORIES = ["utility", "domain", "vps", "hosting", "subscription", "software", "other"];

interface ReminderFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedReminder | null;
  allReminders: SerializedReminder[];
  clients: Array<{ id: string; companyName: string }>;
  domains: Array<{ id: string; domainName: string }>;
  onSaved: () => Promise<void>;
}

export function ReminderFormSheet({
  open,
  onOpenChange,
  editing,
  allReminders,
  clients,
  domains,
  onSaved,
}: ReminderFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("utility");
  const [newCatName, setNewCatName] = useState("");
  const [provider, setProvider] = useState("");
  const [cost, setCost] = useState("0");
  const [currency, setCurrency] = useState("BDT");
  const [dueDate, setDueDate] = useState(() => toLocalDateString());
  const [dueTime, setDueTime] = useState("");
  const [billingCycle, setBillingCycle] = useState<
    "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly" | "one_time"
  >("monthly");
  const [autoRenew, setAutoRenew] = useState(false);
  const [clientId, setClientId] = useState("none");
  const [domainId, setDomainId] = useState("none");
  const [reminderValue, setReminderValue] = useState("7");
  const [reminderUnit, setReminderUnit] = useState<"minutes" | "hours" | "days">("days");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setCategory(editing.category);
      setNewCatName("");
      setProvider(editing.provider ?? "");
      setCost(String(editing.cost));
      setCurrency(editing.currency);
      setDueDate(editing.dueDate);
      setDueTime(editing.dueTime ?? "");
      setBillingCycle(
        (["weekly", "monthly", "quarterly", "half_yearly", "yearly", "one_time"].includes(
          editing.billingCycle
        )
          ? editing.billingCycle
          : "monthly") as typeof billingCycle
      );
      setAutoRenew(editing.autoRenew);
      setClientId(editing.clientId ?? "none");
      setDomainId(editing.domainId ?? "none");
      setReminderValue(String(editing.reminderValue));
      setReminderUnit(
        (["minutes", "hours", "days"].includes(editing.reminderUnit)
          ? editing.reminderUnit
          : "days") as typeof reminderUnit
      );
      setNotes(editing.notes ?? "");
    } else {
      setName("");
      setCategory("utility");
      setNewCatName("");
      setProvider("");
      setCost("0");
      setCurrency("BDT");
      setDueDate(toLocalDateString());
      setDueTime("");
      setBillingCycle("monthly");
      setAutoRenew(false);
      setClientId("none");
      setDomainId("none");
      setReminderValue("7");
      setReminderUnit("days");
      setNotes("");
    }
  }, [open, editing]);

  const customCategories = useMemo(() => {
    const defaults = new Set(DEFAULT_CATEGORIES);
    return Array.from(
      new Set(allReminders.map((r) => r.category).filter((c) => c && !defaults.has(c)))
    );
  }, [allReminders]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    let finalCategory = category;
    if (category === "create_new") {
      if (!newCatName.trim()) {
        toast.error("Please enter a category name.");
        return;
      }
      finalCategory = newCatName.trim().toLowerCase().replace(/\s+/g, "_");
    }

    const isLegacyNonBdt = Boolean(editing) && editing!.currency.toUpperCase() !== "BDT";
    setSubmitting(true);
    const payload = {
      name,
      category: finalCategory,
      provider,
      cost: Number(cost) || 0,
      ...(isLegacyNonBdt ? {} : { currency: "BDT" }),
      dueDate: dueDate || toLocalDateString(),
      dueTime: dueTime || null,
      billingCycle,
      autoRenew,
      clientId: clientId === "none" ? null : clientId,
      domainId: domainId === "none" ? null : domainId,
      reminderValue: Number(reminderValue) || 7,
      reminderUnit,
      notes,
    };

    const res = editing
      ? await updateReminder({ id: editing.id, ...payload })
      : await createReminder(payload);
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editing ? "Reminder updated." : "Reminder created.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? `Edit ${editing.name}` : "New Reminder / Renewal"}</SheetTitle>
            <SheetDescription>
              Schedule recurring bills, VPS/hosting renewals, or custom reminders synced to iCal.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<BellRing />} title="Reminder Details">
              <div className="space-y-1.5">
                <Label htmlFor="rem-name">Reminder Title</Label>
                <Input
                  id="rem-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Contabo Production VPS, Office Fiber Internet"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="cursor-pointer capitalize">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[...DEFAULT_CATEGORIES, ...customCategories].map((c) => (
                        <SelectItem key={c} value={c} className="capitalize">
                          {c.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Category...
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rem-provider">Provider / Vendor</Label>
                  <Input
                    id="rem-provider"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder="e.g. Contabo, DESCO, Link3"
                  />
                </div>
              </div>

              {category === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="rem-new-cat">Custom Category Name</Label>
                  <Input
                    id="rem-new-cat"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="e.g. SSL Certificate, Office Rent"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="rem-cost">Estimated Cost</Label>
                  <Input
                    id="rem-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="e.g. 2500"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rem-currency">Currency</Label>
                  <Input
                    id="rem-currency"
                    value={
                      editing && editing.currency.toUpperCase() !== "BDT"
                        ? `Legacy (${editing.currency}) — preserved`
                        : "BDT (৳)"
                    }
                    readOnly
                    disabled
                    placeholder="BDT (৳)"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<CalendarClock />} title="Schedule & Alerts">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Next Due Date</Label>
                  <FlatDatePicker date={dueDate} onChange={setDueDate} placeholder="Select due date" />
                </div>
                <div className="space-y-1.5">
                  <Label>Due Time (Optional)</Label>
                  <FlatTimePicker
                    value={dueTime}
                    onChange={setDueTime}
                    placeholder="All-day (optional time)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Recurrence Cycle</Label>
                  <Select
                    value={billingCycle}
                    onValueChange={(v) => setBillingCycle(v as typeof billingCycle)}
                  >
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="quarterly">Quarterly</SelectItem>
                      <SelectItem value="half_yearly">Half-Yearly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                      <SelectItem value="one_time">One-Time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Alert Lead Time</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={reminderValue}
                      onChange={(e) => setReminderValue(e.target.value)}
                      placeholder="7"
                    />
                    <Select
                      value={reminderUnit}
                      onValueChange={(v) => setReminderUnit(v as typeof reminderUnit)}
                    >
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="days">Days</SelectItem>
                        <SelectItem value="hours">Hours</SelectItem>
                        <SelectItem value="minutes">Minutes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <div>
                  <div className="text-sm font-medium">Auto-Pay / Auto-Renew</div>
                  <div className="text-xs text-muted-foreground">
                    Flagged as auto-charged by provider.
                  </div>
                </div>
                <Switch
                  checked={autoRenew}
                  onCheckedChange={setAutoRenew}
                  aria-label="Toggle auto renew"
                />
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Link2 />} title="Links & Notes">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Client (Optional)</Label>
                  <Select value={clientId} onValueChange={setClientId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Internal / Office" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Internal / Office</SelectItem>
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Linked Domain (Optional)</Label>
                  <Select value={domainId} onValueChange={setDomainId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {domains.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.domainName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rem-notes">Notes</Label>
                <Textarea
                  id="rem-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Account #4421, pay via bKash utility bill"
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
                {editing ? "Save Changes" : "Create Reminder"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
