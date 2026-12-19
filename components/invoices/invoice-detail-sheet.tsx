"use client";

import { useEffect, useState } from "react";
import {
  Ban,
  Banknote,
  Download,
  ExternalLink,
  Loader2,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { downloadV2InvoicePdf, downloadV2ReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import type { RecordPaymentTarget } from "./record-payment-dialog";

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
  onOpenChange: (open: boolean) => void;
  onRecordPayment: (target: RecordPaymentTarget) => void;
  onUpdated: () => void;
}

export function InvoiceDetailSheet({
  invoiceId,
  open,
  onOpenChange,
  onRecordPayment,
  onUpdated,
}: InvoiceDetailSheetProps) {
  const [detail, setDetail] = useState<SerializedInvoiceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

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
    if (!open || !invoiceId) {
      setDetail(null);
      return;
    }
    void loadDetail(invoiceId);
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

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-xl">
          <div className="py-3 px-6 border-b border-border/40 shrink-0">
            <SheetHeader>
              <div className="flex items-center gap-2 pr-6">
                <SheetTitle className="font-mono">
                  {detail?.invoiceNumber ?? "Invoice Details"}
                </SheetTitle>
                {detail && (
                  <Badge variant="outline" className={cn("text-[10px]", statusClass(detail.status))}>
                    {detail.status}
                  </Badge>
                )}
              </div>
              <SheetDescription>
                {detail ? `${detail.clientName} · ${detail.title}` : "Loading invoice ledger..."}
              </SheetDescription>
            </SheetHeader>
          </div>

          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            {loading || !detail ? (
              <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading invoice details...
              </div>
            ) : (
              <>
                {/* Meta & Badges */}
                <div className="flex flex-wrap gap-2">
                  {detail.serviceName && (
                    <Badge variant="outline" className="text-xs">
                      Service: {detail.serviceName}
                    </Badge>
                  )}
                  {detail.installment && (
                    <Badge
                      variant="outline"
                      className="text-xs bg-primary/10 text-primary border-primary/20"
                    >
                      Installment #{detail.installment.sequenceNo}: {detail.installment.title}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs rounded-xl border border-border/50 bg-card/45 p-3">
                  <div>
                    <p className="text-muted-foreground">Issue Date</p>
                    <p className="font-semibold mt-0.5">{formatDate(detail.issueDate)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Due Date</p>
                    <p className="font-semibold mt-0.5">{formatDate(detail.dueDate)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Remaining Due</p>
                    <p
                      className={cn(
                        "font-mono font-bold mt-0.5",
                        detail.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600"
                      )}
                    >
                      {formatCurrency(detail.dueAmount, detail.currency)}
                    </p>
                  </div>
                </div>

                {/* Line Items */}
                <div className="rounded-xl border border-border/50 overflow-hidden bg-card/45">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Unit</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="text-xs">{item.description}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {item.quantity}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {formatCurrency(item.unitPrice, detail.currency)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {formatCurrency(item.lineTotal, detail.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Totals Breakdown */}
                <div className="rounded-xl border border-border/50 bg-muted/20 p-3.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-mono">
                      {formatCurrency(detail.subtotal, detail.currency)}
                    </span>
                  </div>
                  {detail.discount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Discount</span>
                      <span className="font-mono text-emerald-600">
                        -{formatCurrency(detail.discount, detail.currency)}
                      </span>
                    </div>
                  )}
                  {detail.tax > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tax ({detail.taxRate}%)</span>
                      <span className="font-mono">{formatCurrency(detail.tax, detail.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-sm pt-1 border-t border-border/50">
                    <span>Total</span>
                    <span className="font-mono">
                      {formatCurrency(detail.totalAmount, detail.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                    <span>Verified Paid</span>
                    <span className="font-mono">
                      {formatCurrency(detail.paidAmount, detail.currency)}
                    </span>
                  </div>
                </div>

                {/* Payment Ledger History */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Payment Ledger History ({detail.payments.length})
                  </h4>
                  {detail.payments.length === 0 ? (
                    <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border p-4 text-center">
                      No payments recorded against this invoice yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.payments.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-lg border border-border/50 bg-card/45 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold">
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
                </div>

                {detail.notes && (
                  <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs">
                    <p className="font-semibold text-muted-foreground mb-1">Notes</p>
                    <p className="whitespace-pre-line">{detail.notes}</p>
                  </div>
                )}
              </>
            )}
          </div>

          {detail && (
            <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 cursor-pointer"
                  disabled={pdfBusy}
                  onClick={() => void handleDownloadInvoice()}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Invoice PDF
                </Button>
                {detail.paidAmount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 cursor-pointer"
                    disabled={pdfBusy}
                    onClick={() => void handleDownloadReceipt()}
                  >
                    <Receipt className="mr-1.5 h-3.5 w-3.5" /> Receipt PDF
                  </Button>
                )}
                {detail.status === "DRAFT" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="cursor-pointer"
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
                      className="text-destructive hover:text-destructive cursor-pointer"
                      disabled={busyStatus}
                      onClick={() => setConfirmVoid(true)}
                    >
                      <Ban className="mr-1.5 h-3.5 w-3.5" /> Void
                    </Button>
                  )}
              </div>

              {detail.dueAmount > 0 && detail.status !== "VOID" && detail.status !== "PAID" && (
                <SheetFooter>
                  <Button
                    type="button"
                    className="w-full cursor-pointer"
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
                    <Banknote className="mr-1.5 h-4 w-4" />
                    Record Payment ({formatCurrency(detail.dueAmount, detail.currency)} due)
                  </Button>
                </SheetFooter>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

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
