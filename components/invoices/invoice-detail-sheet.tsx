"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Banknote,
  Calendar,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  ListChecks,
  Loader2,
  Printer,
  Receipt,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import {
  getInvoiceDetail,
  updateInvoiceStatus,
  type SerializedInvoiceDetail,
} from "@/app/actions/invoices";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import {
  buildInitialStudioDraft,
  type WorkspaceBrandingInfo,
} from "@/lib/invoice-templates";
import { downloadV2InvoicePdf, downloadV2ReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import { LetterheadInvoicePaper } from "./studio/letterhead-invoice-paper";
import { ScaledA4Preview } from "./studio/scaled-a4-preview";
import type { RecordPaymentTarget } from "./record-payment-dialog";

const DEFAULT_BRANDING: WorkspaceBrandingInfo = {
  companyName: "CodeNext IT",
  tagline: "Open New Door of Possibilities",
  website: "www.codenextit.com",
  email: "codenextit@gmail.com",
  phone: "+880 1788 428 280 , +880 1300 793 313",
  address: "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",
  logoUrl: null,
};

function statusClass(status: string): string {
  switch (status) {
    case "PAID":
    case "VERIFIED":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
    case "REJECTED":
    case "VOID":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "PARTIAL":
    case "PENDING":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "SENT":
      return "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function statusDotClass(status: string): string {
  switch (status) {
    case "PAID":
    case "VERIFIED":
      return "bg-emerald-500";
    case "OVERDUE":
    case "REJECTED":
    case "VOID":
      return "bg-rose-500";
    case "PARTIAL":
    case "PENDING":
      return "bg-amber-500";
    case "SENT":
      return "bg-blue-500";
    default:
      return "bg-muted-foreground/60";
  }
}

function sourceLabel(source: string): string {
  switch (source) {
    case "CLIENT_PROOF":
      return "Client Proof";
    case "AUTO_GATEWAY":
      return "Auto Gateway";
    default:
      return "Admin";
  }
}

interface InvoiceDetailSheetProps {
  invoiceId: string | null;
  open: boolean;
  branding?: WorkspaceBrandingInfo;
  onOpenChange: (open: boolean) => void;
  onRecordPayment: (target: RecordPaymentTarget) => void;
  onUpdated: () => void;
}

export function InvoiceDetailSheet({
  invoiceId,
  open,
  branding = DEFAULT_BRANDING,
  onOpenChange,
  onRecordPayment,
  onUpdated,
}: InvoiceDetailSheetProps) {
  const [detail, setDetail] = useState<SerializedInvoiceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<"a4" | "items" | "payments">("a4");

  const loadDetail = async (id: string) => {
    setLoading(true);
    const res = await getInvoiceDetail(id);
    if (res.ok) {
      setDetail(res.data);
    } else {
      toast.error(res.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!open || !invoiceId) return;
    let cancelled = false;
    void getInvoiceDetail(invoiceId).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setDetail(res.data);
      } else {
        toast.error(res.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, invoiceId]);

  const handleStatusChange = async (nextStatus: "SENT" | "VOID") => {
    if (!detail) return;
    setBusyStatus(true);
    try {
      const res = await updateInvoiceStatus(detail.id, nextStatus);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Invoice ${detail.invoiceNumber} marked as ${nextStatus}.`);
      setConfirmVoid(false);
      await loadDetail(detail.id);
      onUpdated();
    } finally {
      setBusyStatus(false);
    }
  };

  const handleDownloadInvoice = async () => {
    if (!detail) return;
    setPdfBusy(true);
    try {
      await downloadV2InvoicePdf(detail);
      toast.success(`Downloaded ${detail.invoiceNumber}.pdf`);
    } catch (err: unknown) {
      console.error(err);
      toast.error("Failed to generate invoice PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadReceipt = async () => {
    if (!detail) return;
    setPdfBusy(true);
    try {
      await downloadV2ReceiptPdf(detail);
      toast.success(`Downloaded RCP-${detail.invoiceNumber}.pdf`);
    } catch (err: unknown) {
      console.error(err);
      toast.error("Failed to generate receipt PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  const activeDetail = detail && detail.id === invoiceId ? detail : null;
  const previewDraft = useMemo(
    () => (activeDetail ? buildInitialStudioDraft(activeDetail, branding, null) : null),
    [activeDetail, branding]
  );
  const paidPct =
    activeDetail && activeDetail.totalAmount > 0
      ? Math.min(100, Math.round((activeDetail.paidAmount / activeDetail.totalAmount) * 100))
      : 0;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDetail(null);
            setActiveTab("a4");
            setLoading(false);
          } else {
            setLoading(true);
          }
          onOpenChange(nextOpen);
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[780px] p-0 gap-0 overflow-hidden rounded-2xl border-border/60 shadow-2xl bg-background">
          {/* Compact Modal Header */}
          <div className="relative overflow-hidden border-b border-border/50 bg-muted/20 px-5 py-3.5 pr-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-primary/10 blur-2xl"
            />
            <DialogHeader className="relative space-y-1 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl gradient-primary text-primary-foreground shadow-sm">
                    <Receipt className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle className="font-mono text-base font-bold tracking-tight">
                        {detail?.invoiceNumber ?? "Invoice Details"}
                      </DialogTitle>
                      {detail && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2 py-0 text-[10px] font-medium",
                            statusClass(detail.status)
                          )}
                        >
                          <span
                            className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(detail.status))}
                          />
                          {detail.status}
                        </Badge>
                      )}
                    </div>
                    <DialogDescription className="text-xs truncate">
                      {detail
                        ? `${detail.clientName} · ${detail.title}`
                        : "Loading invoice ledger..."}
                    </DialogDescription>
                  </div>
                </div>

                {detail && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-lg px-2.5 text-xs border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary cursor-pointer shrink-0"
                  >
                    <Link href={`/finance/invoices/${detail.id}/print`}>
                      <Printer className="mr-1.5 h-3.5 w-3.5" /> Open in A4 Studio
                    </Link>
                  </Button>
                )}
              </div>
            </DialogHeader>
          </div>

          {/* Compact Scrollable Body */}
          <div className="max-h-[65vh] overflow-y-auto p-4 sm:p-5 space-y-3">
            {loading || !detail || !activeDetail ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading invoice details...
              </div>
            ) : (
              <>
                {/* Compact 3-Metric Summary Strip */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-border/60 bg-card/55 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total
                    </p>
                    <p className="font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5">
                      {formatCurrency(detail.totalAmount, detail.currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Verified Paid
                    </p>
                    <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatCurrency(detail.paidAmount, detail.currency)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      "rounded-xl border p-3",
                      detail.dueAmount > 0
                        ? "border-rose-500/25 bg-rose-500/[0.06]"
                        : "border-border/60 bg-card/55"
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Remaining Due
                    </p>
                    <p
                      className={cn(
                        "font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5",
                        detail.dueAmount > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {formatCurrency(detail.dueAmount, detail.currency)}
                    </p>
                  </div>
                </div>

                {/* Inline Dates + Service/Installment + Progress */}
                <div className="rounded-xl border border-border/50 bg-muted/20 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Issued: <strong className="text-foreground">{formatDate(detail.issueDate)}</strong>
                      </span>
                      <span>
                        Due: <strong className="text-foreground">{formatDate(detail.dueDate)}</strong>
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {paidPct}% collected
                    </span>
                  </div>
                  {detail.totalAmount > 0 && detail.status !== "VOID" && (
                    <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                  )}
                  {(detail.serviceName || detail.installment) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {detail.serviceName && detail.serviceId && (
                        <Link href={`/billing/services?serviceId=${detail.serviceId}`}>
                          <Badge
                            variant="outline"
                            className="text-[10px] rounded-full bg-primary/[0.07] text-primary border-primary/25 hover:bg-primary/15 transition-colors cursor-pointer"
                          >
                            Service: {detail.serviceName}
                          </Badge>
                        </Link>
                      )}
                      {detail.serviceName && !detail.serviceId && (
                        <Badge variant="outline" className="text-[10px] rounded-full bg-background/70">
                          Service: {detail.serviceName}
                        </Badge>
                      )}
                      {detail.installment && (
                        <Badge
                          variant="outline"
                          className="text-[10px] rounded-full bg-primary/10 text-primary border-primary/20"
                        >
                          Installment #{detail.installment.sequenceNo}: {detail.installment.title}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                {/* Compact Segmented Tabs (A4 Preview / Items / Payments) */}
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => setActiveTab(v as "a4" | "items" | "payments")}
                  className="space-y-2.5"
                >
                  <div className="overflow-x-auto pb-1 scrollbar-hide bg-transparent border-none">
                    <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[460px] md:grid-cols-3 p-1 h-auto bg-card/75 border border-primary/12 rounded-2xl cnit-glow-surface gap-1 whitespace-nowrap">
                      <TabsTrigger
                        value="a4"
                        className="gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        A4 Design
                      </TabsTrigger>
                      <TabsTrigger
                        value="items"
                        className="gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        Line Items ({detail.items.length})
                      </TabsTrigger>
                      <TabsTrigger
                        value="payments"
                        className="gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Payments ({detail.payments.length})
                      </TabsTrigger>
                    </TabsList>
                  </div>

                  <TabsContent value="a4" className="mt-0">
                    {previewDraft && (
                      <ScaledA4Preview>
                        <LetterheadInvoicePaper
                          draft={previewDraft}
                          currency={detail.currency}
                          logoUrl={branding.logoUrl}
                          onChange={() => {}}
                        />
                      </ScaledA4Preview>
                    )}
                  </TabsContent>

                  <TabsContent value="items" className="mt-0 space-y-2.5">
                    <div className="rounded-xl border border-border/50 overflow-hidden bg-card/45">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/35 hover:bg-muted/35">
                            <TableHead className="text-[11px] h-9">Description</TableHead>
                            <TableHead className="text-[11px] h-9 text-right">Qty</TableHead>
                            <TableHead className="text-[11px] h-9 text-right">Unit</TableHead>
                            <TableHead className="text-[11px] h-9 text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detail.items.map((item) => (
                            <TableRow key={item.id}>
                              <TableCell className="text-xs py-2">{item.description}</TableCell>
                              <TableCell className="text-right font-mono tabular-nums text-xs py-2">
                                {item.quantity}
                              </TableCell>
                              <TableCell className="text-right font-mono tabular-nums text-xs py-2">
                                {formatCurrency(item.unitPrice, detail.currency)}
                              </TableCell>
                              <TableCell className="text-right font-mono tabular-nums text-xs font-semibold py-2">
                                {formatCurrency(item.lineTotal, detail.currency)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    <div className="rounded-xl border border-border/50 bg-muted/20 p-3 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(detail.subtotal, detail.currency)}
                        </span>
                      </div>
                      {detail.discount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Discount</span>
                          <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            -{formatCurrency(detail.discount, detail.currency)}
                          </span>
                        </div>
                      )}
                      {detail.tax > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Tax ({detail.taxRate}%)</span>
                          <span className="font-mono tabular-nums">
                            {formatCurrency(detail.tax, detail.currency)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-sm pt-1 border-t border-border/50">
                        <span>Total</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(detail.totalAmount, detail.currency)}
                        </span>
                      </div>
                    </div>

                    {detail.notes && (
                      <div className="rounded-xl border border-border/50 bg-muted/20 p-3 text-xs">
                        <p className="font-semibold text-muted-foreground mb-1">Notes</p>
                        <p className="whitespace-pre-line">{detail.notes}</p>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="payments" className="mt-0">
                    {detail.payments.length === 0 ? (
                      <p className="text-xs text-muted-foreground rounded-xl border border-dashed border-border p-6 text-center">
                        No payments recorded against this invoice yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {detail.payments.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-border/50 bg-card/45 p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono tabular-nums font-bold">
                                  {formatCurrency(p.amount, p.currency)}
                                </span>
                                <Badge variant="outline" className="text-[10px]">
                                  {p.method.replace(/_/g, " ")}
                                </Badge>
                                <Badge variant="secondary" className="text-[10px]">
                                  {sourceLabel(p.source)}
                                </Badge>
                              </div>
                              <Badge
                                variant="outline"
                                className={cn("text-[10px]", statusClass(p.verificationStatus))}
                              >
                                {p.verificationStatus}
                              </Badge>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <span>
                                {p.trxId ? `TrxID: ${p.trxId} · ` : ""}
                                {formatDateTime(p.paidAt)}
                              </span>
                              {p.proofUrl && (
                                <a
                                  href={p.proofUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                                >
                                  View Proof <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            {p.rejectionReason && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                Rejection reason: {p.rejectionReason}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </>
            )}
          </div>

          {/* Compact Single-Row Fixed Modal Footer */}
          {detail && (
            <div className="border-t border-border/50 bg-card/60 px-4 sm:px-5 py-3">
              <div className="flex flex-row flex-nowrap items-center gap-2 overflow-x-auto scrollbar-hide">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                  disabled={pdfBusy}
                  onClick={() => void handleDownloadInvoice()}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Invoice PDF
                </Button>
                {detail.paidAmount > 0 && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                      disabled={pdfBusy}
                      onClick={() => void handleDownloadReceipt()}
                    >
                      <Receipt className="mr-1.5 h-3.5 w-3.5" /> Receipt PDF
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                    >
                      <Link href={`/finance/invoices/${detail.id}/print?template=official_receipt`}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" /> A4 Receipt
                      </Link>
                    </Button>
                  </>
                )}
                {detail.status === "DRAFT" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                    disabled={busyStatus}
                    onClick={() => void handleStatusChange("SENT")}
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" /> Mark Sent
                  </Button>
                )}
                {detail.status !== "PAID" &&
                  detail.status !== "VOID" &&
                  detail.paidAmount === 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs text-destructive hover:text-destructive cursor-pointer"
                      disabled={busyStatus}
                      onClick={() => setConfirmVoid(true)}
                    >
                      <Ban className="mr-1.5 h-3.5 w-3.5" /> Void
                    </Button>
                  )}
                {detail.dueAmount > 0 && detail.status !== "VOID" && detail.status !== "PAID" && (
                  <Button
                    type="button"
                    size="sm"
                    className="ml-auto shrink-0 whitespace-nowrap h-8 px-3 rounded-lg gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-opacity text-xs font-semibold cursor-pointer"
                    onClick={() =>
                      onRecordPayment({
                        id: detail.id,
                        invoiceNumber: detail.invoiceNumber,
                        clientName: detail.clientName,
                        currency: detail.currency,
                        dueAmount: detail.dueAmount,
                      })
                    }
                  >
                    <Banknote className="mr-1.5 h-3.5 w-3.5" />
                    Record Payment ({formatCurrency(detail.dueAmount, detail.currency)})
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmVoid} onOpenChange={setConfirmVoid}>
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Void invoice {detail?.invoiceNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              This marks the invoice as VOID so it no longer counts toward balances or software
              license suspension.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyStatus}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleStatusChange("VOID")}
              disabled={busyStatus}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busyStatus ? "Voiding..." : "Confirm Void"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
