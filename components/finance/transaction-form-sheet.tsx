"use client";

import { useEffect, useMemo, useState } from "react";
import type { TransactionType } from "@prisma/client";
import { ArrowLeftRight, Link2, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  createTransaction,
  updateTransaction,
  type SerializedTransaction,
} from "@/app/actions/transactions";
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
import { toLocalDateString } from "@/lib/format";

const DEFAULT_EXPENSE_CATEGORIES = [
  "snacks",
  "office_rent",
  "utility",
  "software_license",
  "domain_renewal",
  "salary",
  "marketing",
  "equipment",
  "travel",
  "other",
];

const DEFAULT_INCOME_CATEGORIES = [
  "project_income",
  "retainer",
  "training_fees",
  "subscription",
  "other",
];

interface TransactionFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SerializedTransaction | null;
  allTransactions: SerializedTransaction[];
  clients: Array<{ id: string; companyName: string }>;
  invoices: Array<{ id: string; invoiceNumber: string; title: string; clientId: string }>;
  employees: Array<{ id: string; fullName: string }>;
  founders: Array<{ id: string; name: string; email: string }>;
  onSaved: () => Promise<void>;
}

export function TransactionFormSheet({
  open,
  onOpenChange,
  editing,
  allTransactions,
  clients,
  invoices,
  employees,
  founders,
  onSaved,
}: TransactionFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [category, setCategory] = useState("snacks");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [date, setDate] = useState(() => toLocalDateString());
  const [description, setDescription] = useState("");
  const [clientId, setClientId] = useState("none");
  const [invoiceId, setInvoiceId] = useState("none");
  const [employeeId, setEmployeeId] = useState("none");
  const [founderUserId, setFounderUserId] = useState("none");

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setCurrency(editing.currency);
      setCategory(editing.category);
      setNewCategoryName("");
      setDate(editing.date);
      setDescription(editing.description ?? "");
      setClientId(editing.clientId ?? "none");
      setInvoiceId(editing.invoiceId ?? "none");
      setEmployeeId(editing.employeeId ?? "none");
      setFounderUserId(editing.founderUserId ?? "none");
    } else {
      setType("EXPENSE");
      setAmount("");
      setCurrency("BDT");
      setCategory("snacks");
      setNewCategoryName("");
      setDate(toLocalDateString());
      setDescription("");
      setClientId("none");
      setInvoiceId("none");
      setEmployeeId("none");
      setFounderUserId("none");
    }
  }, [open, editing]);

  const customExpenseCategories = useMemo(() => {
    const defaults = new Set(DEFAULT_EXPENSE_CATEGORIES);
    return Array.from(
      new Set(
        allTransactions
          .filter((tx) => tx.type === "EXPENSE" && tx.category && !defaults.has(tx.category))
          .map((tx) => tx.category)
      )
    );
  }, [allTransactions]);

  const customIncomeCategories = useMemo(() => {
    const defaults = new Set(DEFAULT_INCOME_CATEGORIES);
    return Array.from(
      new Set(
        allTransactions
          .filter((tx) => tx.type === "INCOME" && tx.category && !defaults.has(tx.category))
          .map((tx) => tx.category)
      )
    );
  }, [allTransactions]);

  const filteredInvoices = useMemo(
    () => (clientId === "none" ? invoices : invoices.filter((i) => i.clientId === clientId)),
    [clientId, invoices]
  );

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType);
    setNewCategoryName("");
    if (nextType === "INCOME") setCategory("project_income");
    else if (nextType === "EXPENSE") setCategory("snacks");
    else if (nextType === "INVESTMENT") setCategory("founder_equity");
    else setCategory("founder_repayment");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Please enter a valid positive amount.");
      return;
    }

    let finalCategory = category;
    if (category === "create_new") {
      if (!newCategoryName.trim()) {
        toast.error("Please enter a custom category name.");
        return;
      }
      finalCategory = newCategoryName.trim().toLowerCase().replace(/\s+/g, "_");
    }

    if ((type === "INVESTMENT" || type === "FOUNDER_REPAYMENT") && founderUserId === "none") {
      toast.error("Please select the founder account.");
      return;
    }

    setSubmitting(true);
    const isLegacyNonBdt =
      Boolean(editing) && editing!.currency.toUpperCase() !== "BDT";
    const payload = {
      type,
      amount: numericAmount,
      ...(isLegacyNonBdt ? {} : { currency: "BDT" }),
      category: finalCategory,
      description,
      date: date || toLocalDateString(),
      clientId: clientId === "none" ? null : clientId,
      invoiceId: invoiceId === "none" ? null : invoiceId,
      employeeId: employeeId === "none" ? null : employeeId,
      founderUserId: founderUserId === "none" ? null : founderUserId,
    };

    const res = editing
      ? await updateTransaction({ id: editing.id, ...payload })
      : await createTransaction(payload);

    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(editing ? "Transaction updated." : "Ledger transaction recorded.");
    onOpenChange(false);
    await onSaved();
  }

  const isEquityType = type === "INVESTMENT" || type === "FOUNDER_REPAYMENT";
  const categoryOptions =
    type === "INCOME"
      ? [...DEFAULT_INCOME_CATEGORIES, ...customIncomeCategories]
      : type === "EXPENSE"
        ? [...DEFAULT_EXPENSE_CATEGORIES, ...customExpenseCategories]
        : [type === "INVESTMENT" ? "founder_equity" : "founder_repayment"];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Ledger Transaction" : "Record Transaction"}</SheetTitle>
            <SheetDescription>
              Log agency income, operating expenses, or founder equity movements.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<ArrowLeftRight />} title="Transaction Details">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Transaction Type</Label>
                  <Select value={type} onValueChange={(v) => handleTypeChange(v as TransactionType)}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EXPENSE">Expense</SelectItem>
                      <SelectItem value="INCOME">Income</SelectItem>
                      <SelectItem value="INVESTMENT">Founder Investment</SelectItem>
                      <SelectItem value="FOUNDER_REPAYMENT">Founder Repayment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <FlatDatePicker date={date} onChange={setDate} placeholder="Select transaction date" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="tx-amount">Amount</Label>
                  <Input
                    id="tx-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 15000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tx-currency">Currency</Label>
                  <Input
                    id="tx-currency"
                    value={
                      editing && editing.currency.toUpperCase() !== "BDT"
                        ? `${editing.currency} (Legacy — preserved)`
                        : "BDT (৳)"
                    }
                    readOnly
                    disabled
                    placeholder="BDT (৳)"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="cursor-pointer capitalize">
                    <SelectValue placeholder="Choose category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryOptions.map((c) => (
                      <SelectItem key={c} value={c} className="capitalize">
                        {c.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                    {!isEquityType && (
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Category...
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {category === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="tx-custom-cat">New Category Name</Label>
                  <Input
                    id="tx-custom-cat"
                    required
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Cloud Hosting, Legal Fees"
                  />
                </div>
              )}
            </SheetSectionCard>

            <SheetSectionCard icon={<Link2 />} title="Links & Memo">
              {isEquityType && (
                <div className="space-y-1.5">
                  <Label>Founder Account</Label>
                  <Select value={founderUserId} onValueChange={setFounderUserId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select founder user" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select a founder...</SelectItem>
                      {founders.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name} ({f.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {type === "INCOME" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label>Linked Client (Optional)</Label>
                    <Select
                      value={clientId}
                      onValueChange={(v) => {
                        setClientId(v);
                        setInvoiceId("none");
                      }}
                    >
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue placeholder="Select client" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No linked client</SelectItem>
                        {clients.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.companyName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Linked Invoice (Optional)</Label>
                    <Select value={invoiceId} onValueChange={setInvoiceId}>
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue placeholder="Select invoice" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No linked invoice</SelectItem>
                        {filteredInvoices.map((inv) => (
                          <SelectItem key={inv.id} value={inv.id}>
                            {inv.invoiceNumber} — {inv.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {type === "EXPENSE" && (
                <div className="space-y-1.5">
                  <Label>Linked Team Member (Optional — e.g. Salary/Reimbursement)</Label>
                  <Select value={employeeId} onValueChange={setEmployeeId}>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="tx-desc">Description / Memo</Label>
                <Textarea
                  id="tx-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Monthly office electricity bill, AWS VPS invoice, or client milestone receipt"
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
                {editing ? "Update Transaction" : "Record Transaction"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
