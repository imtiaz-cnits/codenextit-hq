"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createManualInvoice } from "@/app/actions/invoices";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { formatCurrency, toLocalDateString } from "@/lib/format";

export interface InvoiceClientOption {
  id: string;
  name: string;
  companyName: string;
  currency: string;
}

export interface InvoiceServiceOption {
  id: string;
  clientId: string;
  name: string;
  currency: string;
  amount: number;
}

interface DraftLineItem {
  localId: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

function makeLineItem(idx: number): DraftLineItem {
  return {
    localId: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    description: "",
    quantity: "1",
    unitPrice: "",
  };
}

function addDaysIso(baseIso: string, days: number): string {
  const ms = Date.parse(`${baseIso}T00:00:00.000Z`);
  return new Date(ms + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

interface InvoiceFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: InvoiceClientOption[];
  services: InvoiceServiceOption[];
  onCreated: () => void;
}

export function InvoiceFormSheet({
  open,
  onOpenChange,
  clients,
  services,
  onCreated,
}: InvoiceFormSheetProps) {
  const [clientId, setClientId] = useState("");
  const [serviceId, setServiceId] = useState("__none");
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [discount, setDiscount] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [status, setStatus] = useState<"DRAFT" | "SENT">("SENT");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<DraftLineItem[]>([makeLineItem(0)]);
  const [submitting, setSubmitting] = useState(false);

  const clientServices = useMemo(
    () => services.filter((s) => s.clientId === clientId),
    [services, clientId]
  );

  useEffect(() => {
    if (!open) return;
    const today = toLocalDateString(new Date());
    const firstClient = clients[0];
    setClientId(firstClient?.id ?? "");
    setServiceId("__none");
    setTitle("");
    setCurrency(firstClient?.currency ?? "BDT");
    setIssueDate(today);
    setDueDate(addDaysIso(today, 7));
    setDiscount("0");
    setTaxRate("0");
    setStatus("SENT");
    setNotes("");
    setItems([makeLineItem(0)]);
  }, [open, clients]);

  const handleClientChange = (nextClientId: string) => {
    setClientId(nextClientId);
    setServiceId("__none");
    const matched = clients.find((c) => c.id === nextClientId);
    if (matched) setCurrency(matched.currency);
  };

  const handleServiceChange = (nextServiceId: string) => {
    setServiceId(nextServiceId);
    if (nextServiceId === "__none") return;
    const svc = services.find((s) => s.id === nextServiceId);
    if (!svc) return;
    setCurrency(svc.currency);
    if (!title.trim()) setTitle(svc.name);
    if (items.length === 1 && !items[0].description.trim() && !items[0].unitPrice.trim()) {
      setItems([
        {
          localId: items[0].localId,
          description: svc.name,
          quantity: "1",
          unitPrice: String(svc.amount),
        },
      ]);
    }
  };

  const updateItem = (localId: string, patch: Partial<Omit<DraftLineItem, "localId">>) => {
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it)));
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, it) => {
      const q = Number(it.quantity) || 0;
      const p = Number(it.unitPrice) || 0;
      return sum + q * p;
    }, 0);
    const disc = Math.min(Math.max(0, Number(discount) || 0), subtotal);
    const taxable = Math.max(0, subtotal - disc);
    const rate = Math.min(100, Math.max(0, Number(taxRate) || 0));
    const tax = (taxable * rate) / 100;
    const grandTotal = taxable + tax;
    return { subtotal, disc, tax, grandTotal };
  }, [items, discount, taxRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.error("Please select a client.");
      return;
    }
    if (!issueDate || !dueDate) {
      toast.error("Please select both issue and due dates.");
      return;
    }

    const preparedItems = items
      .filter((it) => it.description.trim().length > 0)
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity) || 0,
        unitPrice: Number(it.unitPrice) || 0,
      }));

    if (preparedItems.length === 0 || totals.grandTotal <= 0) {
      toast.error("Add at least one valid line item with a positive total.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await createManualInvoice({
        clientId,
        serviceId: serviceId === "__none" ? null : serviceId,
        title: title.trim(),
        currency,
        discount: Number(discount) || 0,
        taxRate: Number(taxRate) || 0,
        issueDate,
        dueDate,
        status,
        notes: notes.trim() || null,
        items: preparedItems,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(`Invoice ${res.data.invoiceNumber} created.`);
      onOpenChange(false);
      onCreated();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-lg">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle>Create Manual Invoice</SheetTitle>
            <SheetDescription>
              Issue a custom invoice linked to a client and optional software service.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="inv-client">Client *</Label>
                <Select value={clientId} onValueChange={handleClientChange}>
                  <SelectTrigger id="inv-client">
                    <SelectValue placeholder="Select a client" />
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
                <Label htmlFor="inv-service">Linked Service (Optional)</Label>
                <Select value={serviceId} onValueChange={handleServiceChange}>
                  <SelectTrigger id="inv-service">
                    <SelectValue placeholder="None (Standalone)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">None (Standalone)</SelectItem>
                    {clientServices.map((svc) => (
                      <SelectItem key={svc.id} value={svc.id}>
                        {svc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="inv-title">Invoice Title / Subject *</Label>
                <Input
                  id="inv-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Website Maintenance — January 2027"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-currency">Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="inv-currency">
                    <SelectValue placeholder="Currency" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BDT">BDT (৳)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Issue Date *</Label>
                <FlatDatePicker
                  date={issueDate}
                  onChange={setIssueDate}
                  placeholder="Select issue date"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date *</Label>
                <FlatDatePicker
                  date={dueDate}
                  onChange={setDueDate}
                  placeholder="Select due date"
                />
              </div>
            </div>

            {/* Line Items Builder */}
            <div className="space-y-2.5 rounded-xl border border-border/60 bg-muted/20 p-3.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider">Line Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => setItems((prev) => [...prev, makeLineItem(prev.length)])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
                </Button>
              </div>

              {items.map((item, idx) => (
                <div
                  key={item.localId}
                  className="rounded-lg border border-border/50 bg-background/80 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive cursor-pointer"
                        onClick={() =>
                          setItems((prev) => prev.filter((x) => x.localId !== item.localId))
                        }
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <Input
                    required
                    value={item.description}
                    onChange={(e) => updateItem(item.localId, { description: e.target.value })}
                    placeholder="e.g. Custom ERP Module Development"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={item.quantity}
                      onChange={(e) => updateItem(item.localId, { quantity: e.target.value })}
                      placeholder="Qty (e.g. 1)"
                    />
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={item.unitPrice}
                      onChange={(e) => updateItem(item.localId, { unitPrice: e.target.value })}
                      placeholder="Unit price (e.g. 12000)"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="inv-discount">Discount ({currency})</Label>
                <Input
                  id="inv-discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="e.g. 0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-tax-rate">Tax / VAT (%)</Label>
                <Input
                  id="inv-tax-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder="e.g. 0 or 15"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inv-status">Initial Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "DRAFT" | "SENT")}>
                <SelectTrigger id="inv-status">
                  <SelectValue placeholder="Select initial status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SENT">SENT (Visible in Client Portal)</SelectItem>
                  <SelectItem value="DRAFT">DRAFT (Internal only)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inv-notes">Notes (Optional)</Label>
              <Textarea
                id="inv-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please include invoice number in your bank/bKash reference."
              />
            </div>

            {/* Live Totals Preview */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-mono">{formatCurrency(totals.subtotal, currency)}</span>
              </div>
              {totals.disc > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span className="font-mono text-emerald-600">
                    -{formatCurrency(totals.disc, currency)}
                  </span>
                </div>
              )}
              {totals.tax > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                  <span className="font-mono">{formatCurrency(totals.tax, currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-primary/15 text-sm font-bold">
                <span>Grand Total</span>
                <span className="font-mono">{formatCurrency(totals.grandTotal, currency)}</span>
              </div>
            </div>
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter>
              <Button type="submit" className="w-full cursor-pointer" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating Invoice...
                  </>
                ) : (
                  "Create Invoice"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
