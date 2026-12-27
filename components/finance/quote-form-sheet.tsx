"use client";

import { useEffect, useMemo, useState } from "react";
import type { QuoteStatus } from "@prisma/client";
import { Calculator, FileText, ListChecks, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createQuote,
  updateQuote,
  type SerializedQuote,
} from "@/app/actions/quotes";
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
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, toLocalDateString } from "@/lib/format";

interface DraftLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
}

interface QuoteFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedQuote | null;
  clients: Array<{ id: string; companyName: string; currency: string }>;
  projects: Array<{ id: string; name: string; clientId: string | null }>;
  onSaved: () => Promise<void>;
}

function addDaysIso(days: number): string {
  const base = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return toLocalDateString(base);
}

export function QuoteFormSheet({
  open,
  onOpenChange,
  editing,
  clients,
  projects,
  onSaved,
}: QuoteFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [clientId, setClientId] = useState("none");
  const [projectId, setProjectId] = useState("none");
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [status, setStatus] = useState<QuoteStatus>("DRAFT");
  const [issuedAt, setIssuedAt] = useState(() => toLocalDateString());
  const [validUntil, setValidUntil] = useState(() => addDaysIso(30));
  const [taxRate, setTaxRate] = useState("0");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<DraftLineItem[]>([
    { description: "", quantity: "1", unitPrice: "" },
  ]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setClientId(editing.clientId ?? "none");
      setProjectId(editing.projectId ?? "none");
      setTitle(editing.title);
      setCurrency(editing.currency);
      setStatus(editing.status);
      setIssuedAt(editing.issuedAt);
      setValidUntil(editing.validUntil ?? "");
      setTaxRate(String(editing.taxRate));
      setNotes(editing.notes ?? "");
      setItems(
        editing.items.length > 0
          ? editing.items.map((it) => ({
              description: it.description,
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
            }))
          : [{ description: editing.title, quantity: "1", unitPrice: String(editing.subtotal) }]
      );
    } else {
      setClientId("none");
      setProjectId("none");
      setTitle("");
      setCurrency("BDT");
      setStatus("DRAFT");
      setIssuedAt(toLocalDateString());
      setValidUntil(addDaysIso(30));
      setTaxRate("0");
      setNotes("");
      setItems([{ description: "", quantity: "1", unitPrice: "" }]);
    }
  }, [open, editing]);

  const filteredProjects = useMemo(
    () => (clientId === "none" ? projects : projects.filter((p) => p.clientId === clientId)),
    [clientId, projects]
  );

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, it) => {
      const q = Number(it.quantity) || 0;
      const p = Number(it.unitPrice) || 0;
      return sum + q * p;
    }, 0);
    const rate = Number(taxRate) || 0;
    const taxAmount = (subtotal * rate) / 100;
    return { subtotal, taxAmount, grandTotal: subtotal + taxAmount };
  }, [items, taxRate]);

  function updateItem(idx: number, patch: Partial<DraftLineItem>) {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  function addItemRow() {
    setItems((prev) => [...prev, { description: "", quantity: "1", unitPrice: "" }]);
  }

  function removeItemRow(idx: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedItems = items
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity) || 0,
        unitPrice: Number(it.unitPrice) || 0,
      }))
      .filter((it) => it.description.length > 0 && it.quantity > 0);

    if (cleanedItems.length === 0) {
      toast.error("Please add at least one valid line item.");
      return;
    }

    setSubmitting(true);
    const payload = {
      clientId: clientId === "none" ? null : clientId,
      projectId: projectId === "none" ? null : projectId,
      title,
      currency,
      taxRate: Number(taxRate) || 0,
      status,
      issuedAt: issuedAt || toLocalDateString(),
      validUntil: validUntil || null,
      notes,
      items: cleanedItems,
    };

    if (editing) {
      const res = await updateQuote({ id: editing.id, ...payload });
      setSubmitting(false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Quotation updated.");
    } else {
      const res = await createQuote(payload);
      setSubmitting(false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Quotation ${res.data.number} created.`);
    }

    onOpenChange(false);
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>
              {editing ? `Edit ${editing.number}` : "New Quotation"}
            </SheetTitle>
            <SheetDescription>
              Prepare an itemized client proposal ready for PDF export or 1-click invoice conversion.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<FileText />} title="Proposal Details">
              <div className="space-y-1.5">
                <Label htmlFor="qt-title">Proposal / Quotation Title</Label>
                <Input
                  id="qt-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. School ERP Custom Development & Hosting"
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
                      const found = clients.find((c) => c.id === v);
                      if (found && !editing) setCurrency(found.currency);
                    }}
                  >
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select client" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned / Prospect</SelectItem>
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
                  <Label>Issue Date</Label>
                  <FlatDatePicker date={issuedAt} onChange={setIssuedAt} placeholder="Select issue date" />
                </div>
                <div className="space-y-1.5">
                  <Label>Valid Until</Label>
                  <FlatDatePicker date={validUntil} onChange={setValidUntil} placeholder="Select expiry date" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as QuoteStatus)}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="SENT">Sent</SelectItem>
                      <SelectItem value="ACCEPTED">Accepted</SelectItem>
                      <SelectItem value="REJECTED">Rejected</SelectItem>
                      <SelectItem value="EXPIRED">Expired</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </SheetSectionCard>

            {/* Dynamic Line Items */}
            <SheetSectionCard
              icon={<ListChecks />}
              title="Line Items"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addItemRow}
                  className="h-7 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
                </Button>
              }
            >

              <div className="space-y-2.5">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border/50 bg-muted/20 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        required
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="e.g. Next.js Web Application & Admin Portal"
                      />
                      {items.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => removeItemRow(idx)}
                          className="h-9 w-9 text-destructive shrink-0 cursor-pointer"
                          aria-label="Remove line item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Qty</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                          placeholder="e.g. 1"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Unit Price ({currency})</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={item.unitPrice}
                          onChange={(e) => updateItem(idx, { unitPrice: e.target.value })}
                          placeholder="e.g. 45000"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Calculator />} title="Tax & Scope Summary">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="qt-tax">Tax / VAT Rate (%)</Label>
                  <Input
                    id="qt-tax"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    placeholder="e.g. 0 or 15"
                  />
                </div>
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatCurrency(totals.subtotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Tax ({taxRate || 0}%)</span>
                    <span>{formatCurrency(totals.taxAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm pt-1 border-t border-primary/15">
                    <span>Grand Total</span>
                    <span className="text-primary">{formatCurrency(totals.grandTotal, currency)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qt-notes">Notes / Scope Summary</Label>
                <Textarea
                  id="qt-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Delivery timeline 4 weeks; includes 3 months post-launch support."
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
                {editing ? "Save Quotation Changes" : "Create Quotation"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
