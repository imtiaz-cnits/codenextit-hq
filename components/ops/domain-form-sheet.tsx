"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Globe, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  createDomain,
  updateDomain,
  type SerializedDomain,
} from "@/app/actions/domains";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toLocalDateString } from "@/lib/format";

interface DomainFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedDomain | null;
  clients: Array<{ id: string; companyName: string }>;
  onSaved: () => Promise<void>;
}

export function DomainFormSheet({
  open,
  onOpenChange,
  editing,
  clients,
  onSaved,
}: DomainFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [domainName, setDomainName] = useState("");
  const [clientId, setClientId] = useState("none");
  const [registrar, setRegistrar] = useState("");
  const [renewalDate, setRenewalDate] = useState(() => toLocalDateString());
  const [reminderDays, setReminderDays] = useState("30");
  const [autoRenew, setAutoRenew] = useState(false);
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setDomainName(editing.domainName);
      setClientId(editing.clientId ?? "none");
      setRegistrar(editing.registrar ?? "");
      setRenewalDate(editing.renewalDate);
      setReminderDays(String(editing.reminderDays));
      setAutoRenew(editing.autoRenew);
      setPrice(editing.price !== null ? String(editing.price) : "");
      setCurrency(editing.currency);
      setNotes(editing.notes ?? "");
    } else {
      setDomainName("");
      setClientId("none");
      setRegistrar("");
      setRenewalDate(toLocalDateString());
      setReminderDays("30");
      setAutoRenew(false);
      setPrice("");
      setCurrency("BDT");
      setNotes("");
    }
  }, [open, editing]);

  const isLegacyNonBdt = Boolean(editing) && editing!.currency.toUpperCase() !== "BDT";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      domainName,
      clientId: clientId === "none" ? null : clientId,
      registrar,
      renewalDate: renewalDate || toLocalDateString(),
      reminderDays: Number(reminderDays) || 30,
      autoRenew,
      price: price.trim() === "" ? null : Number(price),
      ...(isLegacyNonBdt ? {} : { currency: "BDT" }),
      notes,
    };

    const res = editing
      ? await updateDomain({ id: editing.id, ...payload })
      : await createDomain(payload);
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editing ? "Domain updated." : "Domain added to tracker.");
    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? `Edit ${editing.domainName}` : "Add Domain"}</SheetTitle>
            <SheetDescription>
              Track client or internal domain registrations, expiry dates, and renewal alerts.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<Globe />} title="Domain Identity">
              <div className="space-y-1.5">
                <Label htmlFor="dom-name">Domain Name</Label>
                <Input
                  id="dom-name"
                  required
                  value={domainName}
                  onChange={(e) => setDomainName(e.target.value)}
                  placeholder="e.g. codenextit.com"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Client</Label>
                  <Select value={clientId} onValueChange={setClientId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select client" />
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
                  <Label htmlFor="dom-reg">Registrar</Label>
                  <Input
                    id="dom-reg"
                    value={registrar}
                    onChange={(e) => setRegistrar(e.target.value)}
                    placeholder="e.g. Namecheap, Cloudflare, GoDaddy"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<CalendarClock />} title="Renewal & Notes">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Renewal / Expiry Date</Label>
                  <FlatDatePicker
                    date={renewalDate}
                    onChange={setRenewalDate}
                    placeholder="Select renewal date"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dom-rem">Remind Days Before</Label>
                  <Input
                    id="dom-rem"
                    type="number"
                    min={1}
                    max={365}
                    value={reminderDays}
                    onChange={(e) => setReminderDays(e.target.value)}
                    placeholder="e.g. 30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="dom-price">Renewal Cost (Optional)</Label>
                  <Input
                    id="dom-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 14.98"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dom-currency">Currency</Label>
                  <Input
                    id="dom-currency"
                    value={
                      isLegacyNonBdt
                        ? `Legacy (${currency}) — preserved`
                        : "BDT (৳)"
                    }
                    readOnly
                    disabled
                    placeholder="BDT (৳)"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                <div>
                  <div className="text-sm font-medium">Auto-Renew Enabled</div>
                  <div className="text-xs text-muted-foreground">
                    Indicate whether the registrar renews this domain automatically.
                  </div>
                </div>
                <Switch
                  checked={autoRenew}
                  onCheckedChange={setAutoRenew}
                  aria-label="Toggle auto-renew"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dom-notes">Notes</Label>
                <Textarea
                  id="dom-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. DNS managed on Cloudflare; client billed annually"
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
                {editing ? "Save Domain Changes" : "Add Domain"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
