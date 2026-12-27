"use client";

import { useMemo, useState } from "react";
import { Calculator, FileClock, FileText, ListChecks, Loader2, Plus, Receipt, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createManualInvoice,
  updateInvoice,
  type InvoiceLineItemSuggestion,
  type SerializedInvoiceDetail,
} from "@/app/actions/invoices";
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
  SheetSectionCard,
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
  lineItemSuggestions?: InvoiceLineItemSuggestion[];
  editingInvoice?: SerializedInvoiceDetail | null;
  draftCount?: number;
  onCreated: () => void;
}

export function InvoiceFormSheet({
  open,
  onOpenChange,
  clients,
  services,
  lineItemSuggestions = [],
  editingInvoice = null,
  draftCount = 0,
  onCreated,
}: InvoiceFormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        {open && (
          <InvoiceFormSheetInner
            key={editingInvoice?.id ?? "new"}
            onOpenChange={onOpenChange}
            clients={clients}
            services={services}
            lineItemSuggestions={lineItemSuggestions}
            editingInvoice={editingInvoice}
            draftCount={draftCount}
            onCreated={onCreated}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function InvoiceFormSheetInner({
  onOpenChange,
  clients,
  services,
  lineItemSuggestions,
  editingInvoice,
  draftCount,
  onCreated,
}: Omit<InvoiceFormSheetProps, "open"> & {
  lineItemSuggestions: InvoiceLineItemSuggestion[];
  editingInvoice: SerializedInvoiceDetail | null;
  draftCount: number;
}) {
  const isEditing = Boolean(editingInvoice);
  const today = toLocalDateString(new Date());
  const firstClient = clients[0];

  const [clientId, setClientId] = useState(
    editingInvoice?.clientId ?? firstClient?.id ?? ""
  );
  const [serviceId, setServiceId] = useState(editingInvoice?.serviceId ?? "__none");
  const [title, setTitle] = useState(editingInvoice?.title ?? "");
  const [currency, setCurrency] = useState(
    editingInvoice?.currency ?? firstClient?.currency ?? "BDT"
  );
  const [issueDate, setIssueDate] = useState(
    editingInvoice ? editingInvoice.issueDate.slice(0, 10) : today
  );
  const [dueDate, setDueDate] = useState(
    editingInvoice ? editingInvoice.dueDate.slice(0, 10) : addDaysIso(today, 7)
  );
  const [discount, setDiscount] = useState(
    editingInvoice ? String(editingInvoice.discount) : "0"
  );
  const [taxRate, setTaxRate] = useState(
    editingInvoice ? String(editingInvoice.taxRate) : "0"
  );
  const [status, setStatus] = useState<"DRAFT" | "SENT">(
    editingInvoice?.status === "DRAFT" ? "DRAFT" : "SENT"
  );
  const [notes, setNotes] = useState(editingInvoice?.notes ?? "");
  const [items, setItems] = useState<DraftLineItem[]>(() =>
    editingInvoice && editingInvoice.items.length > 0
      ? editingInvoice.items.map((it) => ({
          localId: it.id,
          description: it.description,
          quantity: String(it.quantity),
          unitPrice: String(it.unitPrice),
        }))
      : [makeLineItem(0)]
  );
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitAction, setSubmitAction] = useState<"draft" | "save" | null>(null);

  const clientServices = useMemo(
    () => services.filter((s) => s.clientId === clientId),
    [services, clientId]
  );

  // Build prioritized dynamic suggestions (selected client's services first, then global DB services & previous invoice items)
  const dynamicSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: InvoiceLineItemSuggestion[] = [];
    for (const svc of clientServices) {
      const k = svc.name.trim().toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      list.push({
        description: svc.name.trim(),
        unitPrice: svc.amount,
        currency: svc.currency,
        source: "service",
      });
    }
    for (const s of lineItemSuggestions) {
      const k = s.description.trim().toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      list.push(s);
    }
    return list;
  }, [clientServices, lineItemSuggestions]);

  const dynamicDescriptionPlaceholder = useMemo(() => {
    if (serviceId !== "__none") {
      const matchedSvc = services.find((s) => s.id === serviceId);
      if (matchedSvc) return `e.g. ${matchedSvc.name}`;
    }
    if (title.trim()) return `e.g. ${title.trim()}`;
    if (clientServices.length > 0) return `e.g. ${clientServices[0].name}`;
    if (dynamicSuggestions.length > 0) return `e.g. ${dynamicSuggestions[0].description}`;
    return "Enter service or item description";
  }, [serviceId, services, title, clientServices, dynamicSuggestions]);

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

  const saveInvoice = async (mode: "draft" | "submit") => {
    if (!clientId) {
      toast.error("Please select a client.");
      return;
    }
    if (!issueDate || !dueDate) {
      toast.error("Please select both issue and due dates.");
      return;
    }

    const isDraftMode = mode === "draft";
    const cleanedItems = items
      .filter((it) => it.description.trim().length > 0)
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity) > 0 ? Number(it.quantity) : 1,
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      }));

    if (!isDraftMode && (cleanedItems.length === 0 || totals.grandTotal <= 0)) {
      toast.error("Add at least one valid line item with a positive total.");
      return;
    }

    const finalTitle =
      title.trim() ||
      cleanedItems[0]?.description ||
      (isDraftMode ? "Untitled Draft Invoice" : "");

    if (!finalTitle) {
      toast.error("Please enter an invoice title / subject.");
      return;
    }

    const preparedItems =
      cleanedItems.length > 0
        ? cleanedItems
        : [{ description: finalTitle, quantity: 1, unitPrice: 0 }];

    const finalStatus: "DRAFT" | "SENT" = isDraftMode ? "DRAFT" : status;

    setSubmitting(true);
    setSubmitAction(isDraftMode ? "draft" : "save");
    try {
      const payload = {
        clientId,
        serviceId: serviceId === "__none" ? null : serviceId,
        title: finalTitle,
        currency,
        discount: Number(discount) || 0,
        taxRate: Number(taxRate) || 0,
        issueDate,
        dueDate,
        status: finalStatus,
        notes: notes.trim() || null,
        items: preparedItems,
      };

      const res = editingInvoice
        ? await updateInvoice({ ...payload, id: editingInvoice.id })
        : await createManualInvoice(payload);

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        isDraftMode
          ? `Saved ${res.data.invoiceNumber} to Draft Invoices.`
          : editingInvoice
            ? `Invoice ${res.data.invoiceNumber} updated.`
            : `Invoice ${res.data.invoiceNumber} created.`
      );
      onOpenChange(false);
      onCreated();
    } finally {
      setSubmitting(false);
      setSubmitAction(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveInvoice("submit");
  };

  return (
    <>
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>
              {isEditing ? `Edit Invoice — ${editingInvoice?.invoiceNumber}` : "Create Manual Invoice"}
            </SheetTitle>
            <SheetDescription>
              {isEditing
                ? "Update line items, dates, or pricing. Paid invoices are locked for accounting integrity."
                : "Issue a custom invoice linked to a client and optional software service."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<Receipt />} title="Invoice Details">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
            </SheetSectionCard>

            {/* Line Items Builder with Dynamic Suggestions */}
            <SheetSectionCard
              icon={<ListChecks />}
              title="Line Items"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => setItems((prev) => [...prev, makeLineItem(prev.length)])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
                </Button>
              }
            >

              {items.map((item, idx) => {
                const query = item.description.trim().toLowerCase();
                const matches =
                  focusedItemId === item.localId
                    ? dynamicSuggestions
                        .filter((s) => !query || s.description.toLowerCase().includes(query))
                        .slice(0, 6)
                    : [];

                return (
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
                    <div className="relative">
                      <Input
                        required
                        value={item.description}
                        onFocus={() => setFocusedItemId(item.localId)}
                        onBlur={() => {
                          window.setTimeout(() => {
                            setFocusedItemId((cur) => (cur === item.localId ? null : cur));
                          }, 120);
                        }}
                        onChange={(e) => updateItem(item.localId, { description: e.target.value })}
                        placeholder={dynamicDescriptionPlaceholder}
                        autoComplete="off"
                      />
                      {matches.length > 0 && (
                        <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-border bg-popover p-1 shadow-lg max-h-48 overflow-y-auto">
                          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                            <Sparkles className="h-3 w-3 text-primary" /> Suggestions from database
                          </div>
                          {matches.map((s) => (
                            <button
                              key={`${s.source}-${s.description}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                updateItem(item.localId, {
                                  description: s.description,
                                  unitPrice: String(s.unitPrice),
                                });
                                setFocusedItemId(null);
                              }}
                              className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
                            >
                              <span className="truncate font-medium">{s.description}</span>
                              <span className="shrink-0 font-mono tabular-nums text-[11px] text-muted-foreground">
                                {formatCurrency(s.unitPrice, s.currency)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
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
                        placeholder={`Unit price (${currency})`}
                      />
                    </div>
                  </div>
                );
              })}
            </SheetSectionCard>

            <SheetSectionCard icon={<Calculator />} title="Adjustments & Summary">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

              {(!editingInvoice || editingInvoice.paidAmount === 0) && (
                <div className="space-y-1.5">
                  <Label htmlFor="inv-status">Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as "DRAFT" | "SENT")}>
                    <SelectTrigger id="inv-status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SENT">SENT (Visible in Client Portal)</SelectItem>
                      <SelectItem value="DRAFT">DRAFT (Internal only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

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
            </SheetSectionCard>

            <SheetSectionCard icon={<FileText />} title="Notes">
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
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter className="sm:justify-stretch">
              <div className="grid grid-cols-2 gap-3 w-full">
                <div className="relative">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => void saveInvoice("draft")}
                    className="w-full h-10 rounded-xl border-amber-500/35 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 hover:border-amber-500/55 font-semibold cursor-pointer"
                  >
                    {submitting && submitAction === "draft" ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <FileClock className="mr-1.5 h-4 w-4" />
                        Draft
                      </>
                    )}
                  </Button>
                  <span
                    aria-label={`${draftCount} draft invoices`}
                    className="pointer-events-none absolute -top-2 -right-1.5 inline-flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold font-mono tabular-nums text-white shadow-sm ring-2 ring-background"
                  >
                    {draftCount}
                  </span>
                </div>

                <Button
                  type="submit"
                  className="w-full h-10 rounded-xl gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 font-semibold cursor-pointer"
                  disabled={submitting}
                >
                  {submitting && submitAction === "save" ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      {isEditing ? "Saving..." : "Creating..."}
                    </>
                  ) : isEditing ? (
                    "Save Invoice Changes"
                  ) : (
                    "Create Invoice"
                  )}
                </Button>
              </div>
            </SheetFooter>
          </div>
        </form>
    </>
  );
}
