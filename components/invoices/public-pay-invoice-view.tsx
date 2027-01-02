"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { InvoiceStatus, PaymentMethod } from "@prisma/client";
import {
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  Mail,
  Phone,
  Receipt,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { CodeNextInvoiceLogo } from "@/components/invoices/studio/codenext-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const BKASH_NUMBER = "01833925304";
const BANK_DETAILS = {
  accountHolder: "Imtiaz Ahmed",
  accountNumber: "1781920028450",
  bankName: "City Bank PLC",
  branch: "Pabna",
} as const;

type PublicPaymentMethod = "BKASH" | "BANK_TRANSFER" | "CASH";
type TransferChannel = "NPSB" | "BEFTN";

export interface PublicPaymentRecordSummary {
  id: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  trxId: string | null;
  paidAt: string;
}

export interface PublicPayInvoiceData {
  id: string;
  token: string;
  invoiceNumber: string;
  title: string;
  clientCompanyName: string;
  serviceName: string | null;
  currency: string;
  subtotal: number;
  discount: number;
  taxRate: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  issueDate: string;
  dueDate: string;
  paidAt: string | null;
  status: InvoiceStatus;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  pendingPayments: PublicPaymentRecordSummary[];
  verifiedPayments: PublicPaymentRecordSummary[];
  branding: {
    companyName: string;
    website: string;
    email: string | null;
    phone: string | null;
    logoUrl?: string | null;
    paymentInstructions: string | null;
  };
}

function heroStatusMeta(status: InvoiceStatus) {
  switch (status) {
    case "PAID":
      return { label: "PAID", icon: CheckCircle2, dotClass: "bg-emerald-300" };
    case "OVERDUE":
      return { label: "OVERDUE", icon: AlertTriangle, dotClass: "bg-rose-300" };
    case "PARTIAL":
      return { label: "PARTIAL", icon: Clock, dotClass: "bg-amber-300" };
    default:
      return { label: status, icon: Receipt, dotClass: "bg-sky-300" };
  }
}

const METHOD_TABS: ReadonlyArray<{
  id: PublicPaymentMethod;
  label: string;
  icon: typeof Smartphone;
}> = [
  { id: "BKASH", label: "bKash", icon: Smartphone },
  { id: "BANK_TRANSFER", label: "Bank (NPSB/BEFTN)", icon: Building2 },
  { id: "CASH", label: "Cash / Office", icon: Banknote },
];

async function copyTextSafe(value: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement("textarea");
    el.value = value;
    el.setAttribute("readonly", "true");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function PublicPayInvoiceView({ invoice }: { invoice: PublicPayInvoiceData }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [method, setMethod] = useState<PublicPaymentMethod>("BKASH");
  const [transferChannel, setTransferChannel] = useState<TransferChannel>("NPSB");
  const [amount, setAmount] = useState(
    invoice.remainingAmount > 0 ? String(invoice.remainingAmount) : ""
  );
  const [transactionRef, setTransactionRef] = useState("");
  const [senderAccount, setSenderAccount] = useState("");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"bkash" | "bank" | null>(null);

  const statusMeta = heroStatusMeta(invoice.status);
  const isPaid = invoice.status === "PAID" || invoice.remainingAmount <= 0;
  const safeHref = invoice.branding.website.startsWith("http")
    ? invoice.branding.website
    : `https://${invoice.branding.website}`;

  const handleMethodChange = (nextMethod: PublicPaymentMethod) => {
    setMethod(nextMethod);
    setTransactionRef("");
    setSenderAccount("");
  };

  const handleCopy = async (key: "bkash" | "bank", value: string) => {
    const ok = await copyTextSafe(value);
    if (!ok) {
      toast.error("Could not copy automatically. Please copy manually.");
      return;
    }
    setCopiedKey(key);
    toast.success(`Copied ${value}`);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setProofFile(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error("Only JPG, PNG, WEBP images or PDF files are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      toast.error("Receipt file must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    setProofFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Enter a valid BDT payment amount greater than 0.");
      return;
    }
    if (numericAmount > invoice.remainingAmount + 0.01) {
      toast.error(
        `Amount cannot exceed remaining balance (${formatCurrency(invoice.remainingAmount, invoice.currency)}).`
      );
      return;
    }
    if (method !== "CASH" && transactionRef.trim().length < 2) {
      toast.error(
        method === "BKASH"
          ? "Please enter your bKash Transaction ID (TrxID)."
          : "Please enter the Bank Reference / Transfer ID."
      );
      return;
    }
    if (senderAccount.trim().length < 2) {
      toast.error(
        method === "BKASH"
          ? "Please enter the sender bKash number."
          : method === "BANK_TRANSFER"
            ? "Please enter the sender bank and account name."
            : "Please enter the payer / handed over by name."
      );
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("token", invoice.token);
      fd.append("method", method);
      fd.append("amount", String(numericAmount));
      if (transactionRef.trim()) fd.append("trxId", transactionRef.trim());
      fd.append("senderAccount", senderAccount.trim());
      if (method === "BANK_TRANSFER") fd.append("transferChannel", transferChannel);
      if (notes.trim()) fd.append("notes", notes.trim());
      if (proofFile) fd.append("proofFile", proofFile);

      const res = await fetch(`/api/public/pay-invoice/${encodeURIComponent(invoice.id)}`, {
        method: "POST",
        body: fd,
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        toast.error(body.error ?? "Failed to submit payment proof.");
        return;
      }

      setSubmittedRef(transactionRef.trim() || senderAccount.trim());
      setTransactionRef("");
      setSenderAccount("");
      setNotes("");
      setProofFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success("Payment proof submitted! Our billing team will verify it shortly.");
      router.refresh();
    } catch {
      toast.error("Network error submitting payment proof. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fileLabel =
    method === "BKASH"
      ? "Payment Screenshot (Optional · ≤5 MB)"
      : method === "BANK_TRANSFER"
        ? "Bank Slip (Optional · ≤5 MB)"
        : "Receipt Photo (Optional · ≤5 MB)";

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#F4F6FD] dark:bg-background flex flex-col justify-center px-4 sm:px-6 py-3">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          backgroundImage:
            "radial-gradient(640px 260px at 50% 0%, rgba(86, 78, 227, 0.10), transparent 72%)",
        }}
      />
      {/* Strictly centered 1100px container (Tailwind + inline maxWidth safeguard) */}
      <div
        className="relative z-10 max-w-[1100px] w-full mx-auto"
        style={{ maxWidth: "1100px", width: "100%", marginLeft: "auto", marginRight: "auto" }}
      >
        {/* Slim Top Brand Strip */}
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-3 min-w-0">
            {invoice.branding.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={invoice.branding.logoUrl}
                alt={invoice.branding.companyName}
                className="h-7 w-auto object-contain shrink-0"
              />
            ) : (
              <CodeNextInvoiceLogo
                headerHex="#FFFFFF"
                variant="blue"
                className="h-7 w-auto shrink-0 text-slate-900 dark:text-white"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <Badge
              variant="outline"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5"
            >
              <ShieldCheck className="h-3 w-3" /> Verified Secure Link
            </Badge>
            {invoice.branding.phone && (
              <a
                href={`tel:${invoice.branding.phone}`}
                className="hidden sm:inline-flex items-center gap-1 text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground transition-colors"
              >
                <Phone className="h-3 w-3 text-[#564EE3] dark:text-primary" />
                {invoice.branding.phone}
              </a>
            )}
            {invoice.branding.email && (
              <a
                href={`mailto:${invoice.branding.email}`}
                className="hidden md:inline-flex items-center gap-1 text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground transition-colors"
              >
                <Mail className="h-3 w-3 text-[#564EE3] dark:text-primary" />
                {invoice.branding.email}
              </a>
            )}
          </div>
        </header>

        {/* Signature HQ Indigo-Violet Gradient Hero Banner */}
        <div className="cnit-hero-banner relative overflow-hidden rounded-2xl border border-white/15 px-5 py-4 mb-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -top-16 h-40 w-40 rounded-full bg-white/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full bg-fuchsia-400/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/3 -bottom-20 h-32 w-48 rounded-full bg-sky-400/20 blur-3xl"
          />

          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/16 border border-white/25 text-white backdrop-blur-md shadow-inner">
                <Receipt className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-white/75 leading-tight">
                  Official Billing Statement
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <h1 className="text-xl font-bold font-mono tracking-tight leading-tight text-white">
                    {invoice.invoiceNumber}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white border border-white/25">
                    <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dotClass)} />
                    {statusMeta.label}
                  </span>
                </div>
                <p className="text-xs text-white/85 truncate mt-0.5">
                  {invoice.clientCompanyName} · {invoice.serviceName || invoice.title}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5 text-white/85" />
                Due: {formatDate(invoice.dueDate)}
              </span>
              {isPaid ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/95 px-3.5 py-1 text-xs font-bold text-emerald-950 shadow-sm">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid in Full
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-mono font-bold text-indigo-700 shadow-sm">
                  Balance: {formatCurrency(invoice.remainingAmount, invoice.currency)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Balanced 2-Column Workspace (items-start eliminates dead vertical voids) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN (5/12): Compact HQ Invoice Card */}
          <Card className="lg:col-span-5 rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border/60 shadow-sm overflow-hidden">
            <CardContent className="p-4 space-y-3.5">
              {/* Mini 2-Card HQ KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-primary/20 bg-gradient-to-br from-primary/[0.07] via-card/80 to-card p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total Billed
                    </p>
                    <p className="text-lg font-bold font-mono tabular-nums tracking-tight text-foreground mt-0.5 truncate">
                      {formatCurrency(invoice.totalAmount, invoice.currency)}
                    </p>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                    <Receipt className="h-4 w-4" />
                  </div>
                </div>

                <div
                  className={cn(
                    "rounded-xl border p-3 flex items-start justify-between gap-2 bg-gradient-to-br",
                    invoice.remainingAmount > 0
                      ? "border-rose-500/25 from-rose-500/[0.08] via-card/80 to-card"
                      : "border-emerald-500/25 from-emerald-500/[0.08] via-card/80 to-card"
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Remaining Due
                    </p>
                    <p
                      className={cn(
                        "text-lg font-bold font-mono tabular-nums tracking-tight mt-0.5 truncate",
                        invoice.remainingAmount > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {formatCurrency(invoice.remainingAmount, invoice.currency)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      invoice.remainingAmount > 0
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {invoice.remainingAmount > 0 ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                  </div>
                </div>
              </div>

              {/* Compact Metadata Grid */}
              <div className="bg-slate-50/80 dark:bg-muted/30 rounded-xl border border-slate-100 dark:border-border/50 px-3 py-2.5 grid grid-cols-2 gap-y-2 gap-x-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Billed To
                  </p>
                  <p className="font-semibold text-foreground truncate mt-0.5">
                    {invoice.clientCompanyName}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Service
                  </p>
                  <p className="font-semibold text-foreground truncate mt-0.5">
                    {invoice.serviceName || invoice.title}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Issued Date
                  </p>
                  <p className="font-medium text-foreground mt-0.5">
                    {formatDate(invoice.issueDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Verified Paid
                  </p>
                  <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(invoice.paidAmount, invoice.currency)}
                  </p>
                </div>
              </div>

              {/* Clean Line Items Table */}
              <div className="rounded-xl border border-slate-200/75 dark:border-border/55 overflow-hidden bg-card/60">
                <div className="max-h-[160px] overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-slate-50/90 dark:bg-muted/40 sticky top-0">
                      <TableRow className="hover:bg-transparent border-b border-slate-200/70 dark:border-border/50">
                        <TableHead className="h-8 py-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Description
                        </TableHead>
                        <TableHead className="h-8 py-1.5 px-2 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Qty
                        </TableHead>
                        <TableHead className="h-8 py-1.5 px-3 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Amount
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoice.items.map((item) => (
                        <TableRow
                          key={item.id}
                          className="border-b border-slate-100 dark:border-border/40 last:border-b-0"
                        >
                          <TableCell className="text-xs py-2 px-3 font-medium">
                            {item.description}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs py-2 px-2 text-muted-foreground">
                            {item.quantity}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums text-xs font-semibold py-2 px-3 whitespace-nowrap">
                            {formatCurrency(item.lineTotal, invoice.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Compact Pending / Verified Proofs Strip */}
              {(invoice.pendingPayments.length > 0 || invoice.verifiedPayments.length > 0) && (
                <div className="space-y-1.5">
                  {invoice.pendingPayments.slice(0, 2).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span className="truncate font-medium">
                          Pending · {p.method.replace(/_/g, " ")}
                          {p.trxId ? ` (${p.trxId})` : ""}
                        </span>
                      </span>
                      <span className="font-mono font-bold shrink-0">
                        {formatCurrency(p.amount, p.currency)}
                      </span>
                    </div>
                  ))}
                  {invoice.verifiedPayments.slice(0, 2).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-400"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span className="truncate font-medium">
                          Paid · {p.method.replace(/_/g, " ")}
                          {p.trxId ? ` (${p.trxId})` : ""}
                        </span>
                      </span>
                      <span className="font-mono font-bold shrink-0">
                        {formatCurrency(p.amount, p.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Instant-Unlock Reassurance Footer */}
              <div className="bg-indigo-50/75 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/25 rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-indigo-900/85 dark:text-indigo-200">
                <Zap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>
                  Once verified by our billing team, your software license unlocks automatically.
                </span>
              </div>
            </CardContent>
          </Card>

          {/* RIGHT COLUMN (7/12): HQ Payment & Proof Card */}
          <Card className="lg:col-span-7 rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border/60 shadow-sm overflow-hidden">
            <CardContent className="p-4 space-y-3.5">
              {isPaid ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/12 via-emerald-500/5 to-transparent p-8 text-center space-y-2.5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-inner">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h2 className="text-xl font-bold text-emerald-800 dark:text-emerald-300">
                    Invoice Paid — Access Restored
                  </h2>
                  <p className="text-sm text-emerald-900/80 dark:text-emerald-200/80 max-w-md mx-auto">
                    Thank you! This invoice has been fully settled and verified. Your linked
                    software access is active.
                  </p>
                </div>
              ) : (
                <>
                  {/* HQ Segmented Pill Method Selector */}
                  <div className="bg-slate-100/90 dark:bg-white/[0.06] p-1 rounded-xl grid grid-cols-3 gap-1 border border-slate-200/60 dark:border-white/10">
                    {METHOD_TABS.map((opt) => {
                      const Icon = opt.icon;
                      const active = method === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleMethodChange(opt.id)}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer",
                            active
                              ? "bg-[#564EE3] text-white shadow-sm"
                              : "text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-white/70 dark:hover:bg-white/10"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Compact Branded Payment Details Box */}
                  {method === "BKASH" && (
                    <div className="bg-pink-50/70 dark:bg-pink-500/10 border border-pink-200/80 dark:border-pink-500/30 rounded-xl px-3.5 py-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-pink-700 dark:text-pink-300">
                            bKash Payment Number
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="font-mono text-lg font-bold tracking-wide text-slate-900 dark:text-white">
                              {BKASH_NUMBER}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleCopy("bkash", BKASH_NUMBER)}
                              className="h-7 px-2 text-xs rounded-lg bg-white/80 dark:bg-background/60 border-pink-200 dark:border-pink-500/40 hover:bg-pink-100/70 cursor-pointer"
                            >
                              {copiedKey === "bkash" ? (
                                <>
                                  <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 mr-1" />
                                  Copy
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className="rounded-full bg-white/85 dark:bg-pink-500/15 border-pink-200/90 dark:border-pink-500/35 text-pink-700 dark:text-pink-300 text-[10px] font-semibold shrink-0"
                        >
                          Personal / Send Money
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-muted-foreground">
                        Send payment to this number, then enter your TrxID below.
                      </p>
                    </div>
                  )}

                  {method === "BANK_TRANSFER" && (
                    <div className="bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/30 rounded-xl px-3.5 py-2.5 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700/80 dark:text-indigo-300">
                            Account Holder
                          </p>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5">
                            {BANK_DETAILS.accountHolder}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700/80 dark:text-indigo-300">
                            A/C No.
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                              {BANK_DETAILS.accountNumber}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handleCopy("bank", BANK_DETAILS.accountNumber)}
                              className="h-6 px-1.5 text-[11px] rounded-md bg-white/80 dark:bg-background/60 border-indigo-200 dark:border-indigo-500/40 hover:bg-indigo-100/70 cursor-pointer"
                            >
                              {copiedKey === "bank" ? (
                                <>
                                  <Check className="h-3 w-3 mr-0.5 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3 mr-0.5" />
                                  Copy
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700/80 dark:text-indigo-300">
                            Bank Name
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {BANK_DETAILS.bankName}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700/80 dark:text-indigo-300">
                            Branch
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {BANK_DETAILS.branch}
                          </p>
                        </div>
                      </div>
                      <div className="pt-1 border-t border-indigo-200/50 dark:border-indigo-500/20">
                        <span className="inline-flex items-center rounded-full bg-white/85 dark:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-500/35 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          Supports instant NPSB &amp; BEFTN transfers
                        </span>
                      </div>
                    </div>
                  )}

                  {method === "CASH" && (
                    <div className="bg-slate-50 dark:bg-muted/30 border border-slate-200/80 dark:border-border/60 rounded-xl px-3.5 py-2.5 space-y-1 text-xs">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-muted-foreground">
                        Office / Cash Handover
                      </p>
                      <p className="text-slate-600 dark:text-muted-foreground leading-relaxed">
                        Pay directly at the CodeNext IT office or to an authorized representative,
                        then enter the payer name below for billing verification.
                      </p>
                      {(invoice.branding.phone || invoice.branding.email) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-medium text-slate-700 dark:text-foreground/85">
                          {invoice.branding.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 text-[#564EE3] dark:text-primary" />
                              {invoice.branding.phone}
                            </span>
                          )}
                          {invoice.branding.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3 text-[#564EE3] dark:text-primary" />
                              {invoice.branding.email}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {submittedRef && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Proof received (<code className="font-mono font-bold">{submittedRef}</code>
                        ). Access restores automatically upon approval.
                      </span>
                    </div>
                  )}

                  {/* Dynamic Compact 2-Column Proof Form */}
                  <form onSubmit={handleSubmit} className="space-y-2.5">
                    {method === "BKASH" && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-amount"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Amount (BDT ৳) *
                            </Label>
                            <Input
                              id="pub-pay-amount"
                              type="number"
                              min="1"
                              step="0.01"
                              required
                              className="h-9 rounded-lg font-mono"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="e.g. 4000"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-trx"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              bKash Transaction ID (TrxID) *
                            </Label>
                            <Input
                              id="pub-pay-trx"
                              required
                              className="h-9 rounded-lg font-mono"
                              value={transactionRef}
                              onChange={(e) => setTransactionRef(e.target.value)}
                              placeholder="e.g. BKH9X81A22"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-sender"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Sender bKash Number *
                            </Label>
                            <Input
                              id="pub-pay-sender"
                              required
                              className="h-9 rounded-lg"
                              value={senderAccount}
                              onChange={(e) => setSenderAccount(e.target.value)}
                              placeholder="e.g. 017XX-XXXXXX"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-medium text-slate-700 dark:text-foreground/90">
                              {fileLabel}
                            </Label>
                            <div className="flex items-center gap-1.5">
                              <label
                                htmlFor="pub-pay-file"
                                className="relative overflow-hidden flex-1 h-9 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-border bg-slate-50/70 dark:bg-muted/20 px-3 text-xs text-slate-600 dark:text-muted-foreground hover:bg-indigo-50/50 dark:hover:bg-primary/10 hover:border-indigo-300 transition-colors cursor-pointer min-w-0"
                              >
                                <Upload className="h-3.5 w-3.5 shrink-0 text-[#564EE3] dark:text-primary" />
                                <span className="truncate">
                                  {proofFile ? proofFile.name : "Choose JPG / PNG / PDF"}
                                </span>
                                <Input
                                  ref={fileInputRef}
                                  id="pub-pay-file"
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  onChange={handleFileChange}
                                  className="sr-only top-0 left-0 h-px w-px p-0 m-0 border-0"
                                />
                              </label>
                              {proofFile && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 rounded-lg text-destructive shrink-0 cursor-pointer"
                                  onClick={() => {
                                    setProofFile(null);
                                    if (fileInputRef.current) fileInputRef.current.value = "";
                                  }}
                                  aria-label="Remove uploaded file"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="pub-pay-notes"
                            className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                          >
                            Additional Note (Optional)
                          </Label>
                          <Input
                            id="pub-pay-notes"
                            className="h-9 rounded-lg"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Optional remark for our billing team"
                          />
                        </div>
                      </>
                    )}

                    {method === "BANK_TRANSFER" && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-amount"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Amount (BDT ৳) *
                            </Label>
                            <Input
                              id="pub-pay-amount"
                              type="number"
                              min="1"
                              step="0.01"
                              required
                              className="h-9 rounded-lg font-mono"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="e.g. 4000"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-channel"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Transfer Channel *
                            </Label>
                            <Select
                              value={transferChannel}
                              onValueChange={(v) => setTransferChannel(v as TransferChannel)}
                            >
                              <SelectTrigger id="pub-pay-channel" className="h-9 rounded-lg">
                                <SelectValue placeholder="Select channel" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="NPSB">NPSB (Instant)</SelectItem>
                                <SelectItem value="BEFTN">BEFTN</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-trx"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Bank Reference / Transfer ID *
                            </Label>
                            <Input
                              id="pub-pay-trx"
                              required
                              className="h-9 rounded-lg font-mono"
                              value={transactionRef}
                              onChange={(e) => setTransactionRef(e.target.value)}
                              placeholder="e.g. NPSB-20270101-8841"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-sender"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Sender Bank &amp; Account Name *
                            </Label>
                            <Input
                              id="pub-pay-sender"
                              required
                              className="h-9 rounded-lg"
                              value={senderAccount}
                              onChange={(e) => setSenderAccount(e.target.value)}
                              placeholder="e.g. Dutch-Bangla · MACS School"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs font-medium text-slate-700 dark:text-foreground/90">
                              {fileLabel}
                            </Label>
                            <div className="flex items-center gap-1.5">
                              <label
                                htmlFor="pub-pay-file"
                                className="relative overflow-hidden flex-1 h-9 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-border bg-slate-50/70 dark:bg-muted/20 px-3 text-xs text-slate-600 dark:text-muted-foreground hover:bg-indigo-50/50 dark:hover:bg-primary/10 hover:border-indigo-300 transition-colors cursor-pointer min-w-0"
                              >
                                <Upload className="h-3.5 w-3.5 shrink-0 text-[#564EE3] dark:text-primary" />
                                <span className="truncate">
                                  {proofFile ? proofFile.name : "Choose slip / PDF"}
                                </span>
                                <Input
                                  ref={fileInputRef}
                                  id="pub-pay-file"
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  onChange={handleFileChange}
                                  className="sr-only top-0 left-0 h-px w-px p-0 m-0 border-0"
                                />
                              </label>
                              {proofFile && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 rounded-lg text-destructive shrink-0 cursor-pointer"
                                  onClick={() => {
                                    setProofFile(null);
                                    if (fileInputRef.current) fileInputRef.current.value = "";
                                  }}
                                  aria-label="Remove uploaded file"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-notes"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Additional Note (Optional)
                            </Label>
                            <Input
                              id="pub-pay-notes"
                              className="h-9 rounded-lg"
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Optional remark"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {method === "CASH" && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-amount"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Amount (BDT ৳) *
                            </Label>
                            <Input
                              id="pub-pay-amount"
                              type="number"
                              min="1"
                              step="0.01"
                              required
                              className="h-9 rounded-lg font-mono"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="e.g. 4000"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-sender"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Handed Over By / Payer Name *
                            </Label>
                            <Input
                              id="pub-pay-sender"
                              required
                              className="h-9 rounded-lg"
                              value={senderAccount}
                              onChange={(e) => setSenderAccount(e.target.value)}
                              placeholder="e.g. Md Nurul Islam"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label
                              htmlFor="pub-pay-trx"
                              className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                            >
                              Receipt / Voucher No. (Optional)
                            </Label>
                            <Input
                              id="pub-pay-trx"
                              className="h-9 rounded-lg font-mono"
                              value={transactionRef}
                              onChange={(e) => setTransactionRef(e.target.value)}
                              placeholder="e.g. REC-045"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-medium text-slate-700 dark:text-foreground/90">
                              {fileLabel}
                            </Label>
                            <div className="flex items-center gap-1.5">
                              <label
                                htmlFor="pub-pay-file"
                                className="relative overflow-hidden flex-1 h-9 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-border bg-slate-50/70 dark:bg-muted/20 px-3 text-xs text-slate-600 dark:text-muted-foreground hover:bg-indigo-50/50 dark:hover:bg-primary/10 hover:border-indigo-300 transition-colors cursor-pointer min-w-0"
                              >
                                <Upload className="h-3.5 w-3.5 shrink-0 text-[#564EE3] dark:text-primary" />
                                <span className="truncate">
                                  {proofFile ? proofFile.name : "Choose photo / PDF"}
                                </span>
                                <Input
                                  ref={fileInputRef}
                                  id="pub-pay-file"
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  onChange={handleFileChange}
                                  className="sr-only top-0 left-0 h-px w-px p-0 m-0 border-0"
                                />
                              </label>
                              {proofFile && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 rounded-lg text-destructive shrink-0 cursor-pointer"
                                  onClick={() => {
                                    setProofFile(null);
                                    if (fileInputRef.current) fileInputRef.current.value = "";
                                  }}
                                  aria-label="Remove uploaded file"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="pub-pay-notes"
                            className="text-xs font-medium text-slate-700 dark:text-foreground/90"
                          >
                            Additional Note (Optional)
                          </Label>
                          <Input
                            id="pub-pay-notes"
                            className="h-9 rounded-lg"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Optional remark for our billing team"
                          />
                        </div>
                      </>
                    )}

                    <Button
                      type="submit"
                      className="w-full h-10 rounded-xl gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 font-semibold whitespace-nowrap cursor-pointer mt-1"
                      disabled={submitting}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Submitting Payment Proof...
                        </>
                      ) : (
                        <>
                          <Upload className="mr-2 h-4 w-4" />
                          Submit Payment Proof
                        </>
                      )}
                    </Button>
                  </form>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Ultra-Compact Footer */}
        <footer className="mt-3 text-center text-[11px] text-slate-400 dark:text-muted-foreground flex flex-wrap items-center justify-center gap-2">
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Globe className="h-3 w-3" /> {invoice.branding.website}
          </a>
          {invoice.branding.email && (
            <>
              <span>·</span>
              <a
                href={`mailto:${invoice.branding.email}`}
                className="hover:text-foreground transition-colors"
              >
                {invoice.branding.email}
              </a>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
