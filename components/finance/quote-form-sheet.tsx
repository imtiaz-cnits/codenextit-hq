"use client";

import { useMemo, useState } from "react";
import type { QuoteStatus } from "@prisma/client";
import { Calculator, FileText, ListChecks, Loader2, Plus, Save } from "lucide-react";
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
import {
  CustomizableLineItemsBuilder,
  DEFAULT_LINE_ITEM_COLUMNS,
  makeCustomizableLineItem,
  serializeCustomLineItems,
  type CustomizableLineItem,
  type LineItemsColumnConfig,
} from "./customizable-line-items-builder";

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
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        {open && (
          <QuoteFormSheetInner
            key={editing?.id ?? "new"}
            onOpenChange={onOpenChange}
            editing={editing}
            clients={clients}
            projects={projects}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function QuoteFormSheetInner({
  onOpenChange,
  editing,
  clients,
  projects,
  onSaved,
}: Omit<QuoteFormSheetProps, "open">) {
  const [submitting, setSubmitting] = useState(false);
  const [clientId, setClientId] = useState(editing?.clientId ?? "none");
  const [projectId, setProjectId] = useState(editing?.projectId ?? "none");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [currency, setCurrency] = useState(editing?.currency ?? "BDT");
  const [status, setStatus] = useState<QuoteStatus>(editing?.status ?? "DRAFT");
  const [issuedAt, setIssuedAt] = useState(() => editing?.issuedAt ?? toLocalDateString());
  const [validUntil, setValidUntil] = useState(() =>
    editing ? editing.validUntil ?? "" : addDaysIso(30)
  );
  const [taxRate, setTaxRate] = useState(() => (editing ? String(editing.taxRate) : "0"));
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [columns, setColumns] = useState<LineItemsColumnConfig>(DEFAULT_LINE_ITEM_COLUMNS);
  const [items, setItems] = useState<CustomizableLineItem[]>(() =>
    editing
      ? editing.items.length > 0
        ? editing.items.map((it) => ({
            localId: it.id,
            description: it.description,
            typeOrUnit: "",
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
            note: "",
            customValues: {},
          }))
        : [
            {
              ...makeCustomizableLineItem(0),
              description: editing.title,
              unitPrice: String(editing.subtotal),
            },
          ]
      : [makeCustomizableLineItem(0)]
  );

  const filteredProjects = useMemo(
    () => (clientId === "none" ? projects : projects.filter((p) => p.clientId === clientId)),
    [clientId, projects]
  );

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, it) => {
      const q = columns.showQty ? Number(it.quantity) || 0 : 1;
      const p = Number(it.unitPrice) || 0;
      return sum + q * p;
    }, 0);
    const rate = Number(taxRate) || 0;
    const taxAmount = (subtotal * rate) / 100;
    return { subtotal, taxAmount, grandTotal: subtotal + taxAmount };
  }, [items, columns.showQty, taxRate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedItems = serializeCustomLineItems(items, columns);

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
    <>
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
            </SheetSectionCard>

            {/* Customizable Line Items */}
            <SheetSectionCard
              icon={<ListChecks />}
              title="Line Items"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setItems((prev) => [...prev, makeCustomizableLineItem(prev.length)])
                  }
                  className="h-7 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
                </Button>
              }
            >
              <CustomizableLineItemsBuilder
                items={items}
                columns={columns}
                currency={currency}
                descriptionPlaceholder="e.g. Next.js Web Application & Admin Portal"
                onItemsChange={setItems}
                onColumnsChange={setColumns}
              />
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
    </>
  );
}
