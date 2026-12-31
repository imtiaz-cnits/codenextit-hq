"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Receipt,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  listClientPortalInvoices,
  type SerializedClientPortalInvoice,
} from "@/app/actions/invoices";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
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
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import type { PdfClient } from "@/lib/pdf/types";
import { downloadPortalInvoicePdf, downloadPortalReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import { PaymentProofSheet } from "./payment-proof-sheet";

function statusClass(status: string): string {
  switch (status) {
    case "PAID":
    case "VERIFIED":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
    case "REJECTED":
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

export function PortalInvoicesView({
  initialInvoices,
  clientProfile,
}: {
  initialInvoices: SerializedClientPortalInvoice[];
  clientProfile: PdfClient | null;
}) {
  const router = useRouter();
  const [invoices, setInvoices] = useState<SerializedClientPortalInvoice[]>(initialInvoices);
  const [proofTarget, setProofTarget] = useState<SerializedClientPortalInvoice | null>(null);
  const [viewing, setViewing] = useState<SerializedClientPortalInvoice | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);

  const refreshInvoices = async () => {
    const res = await listClientPortalInvoices();
    if (res.ok) {
      setInvoices(res.data);
    } else {
      toast.error(res.error);
    }
    router.refresh();
  };

  const kpis = useMemo(() => {
    const active = invoices.filter(
      (i) => i.status !== "VOID" && i.currency.toUpperCase() === "BDT"
    );
    const totalBilled = active.reduce((s, i) => s + i.totalAmount, 0);
    const totalPaid = active.reduce((s, i) => s + i.paidAmount, 0);
    const outstanding = active.reduce((s, i) => s + i.dueAmount, 0);
    const pendingVerification = active.reduce(
      (s, i) =>
        s +
        i.payments
          .filter(
            (p) =>
              p.verificationStatus === "PENDING" &&
              p.currency.toUpperCase() === "BDT"
          )
          .reduce((ps, p) => ps + p.amount, 0),
      0
    );
    return {
      totalBilled,
      totalPaid,
      outstanding,
      pendingVerification,
      primaryCurrency: "BDT",
    };
  }, [invoices]);

  const handleDownloadPdf = async (
    inv: SerializedClientPortalInvoice,
    kind: "invoice" | "receipt"
  ) => {
    setPdfBusyId(inv.id);
    try {
      if (kind === "invoice") {
        await downloadPortalInvoicePdf(inv, clientProfile);
        toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
      } else {
        await downloadPortalReceiptPdf(inv, clientProfile);
        toast.success(`Downloaded RCP-${inv.invoiceNumber}.pdf`);
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error("Could not generate PDF.");
    } finally {
      setPdfBusyId(null);
    }
  };

  const renderLatestProofStatus = (inv: SerializedClientPortalInvoice) => {
    const latestProof = inv.payments.find(
      (p) => p.verificationStatus === "PENDING" || p.verificationStatus === "REJECTED"
    );
    if (!latestProof) return null;

    if (latestProof.verificationStatus === "PENDING") {
      return (
        <Badge
          variant="outline"
          className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
        >
          <Clock className="mr-1 h-2.5 w-2.5" />
          Proof Under Review ({formatCurrency(latestProof.amount, latestProof.currency)})
        </Badge>
      );
    }

    return (
      <div className="space-y-0.5">
        <Badge
          variant="outline"
          className="text-[10px] bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
        >
          <AlertCircle className="mr-1 h-2.5 w-2.5" /> Proof Rejected
        </Badge>
        {latestProof.rejectionReason && (
          <p className="text-[11px] text-rose-600 dark:text-rose-400">
            Reason: {latestProof.rejectionReason}
          </p>
        )}
      </div>
    );
  };

  const pager = usePagination(invoices, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Receipt className="h-5 w-5" />}
        title="My Invoices"
        description="Review billing history, download invoices/receipts, and submit payment proofs."
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Billed
              </p>
              <p className="text-2xl font-bold font-mono mt-1 truncate">
                {formatCurrency(kpis.totalBilled, kpis.primaryCurrency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-primary/25 bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Paid
              </p>
              <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 truncate">
                {formatCurrency(kpis.totalPaid, kpis.primaryCurrency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Outstanding
              </p>
              <p
                className={cn(
                  "text-2xl font-bold font-mono mt-1 truncate",
                  kpis.outstanding > 0 ? "text-rose-600 dark:text-rose-400" : ""
                )}
              >
                {formatCurrency(kpis.outstanding, kpis.primaryCurrency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Pending Proof
              </p>
              <p className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 truncate">
                {formatCurrency(kpis.pendingVerification, kpis.primaryCurrency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {invoices.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-12 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500" />
            <p className="text-sm font-medium">No invoices yet</p>
            <p className="text-xs text-muted-foreground">
              Issued invoices for your active services will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {pager.pageItems.map((inv) => (
              <Card
                key={inv.id}
                className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/65 border border-border/50"
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold">{inv.invoiceNumber}</p>
                      <p className="text-sm font-semibold truncate">
                        {inv.serviceName || inv.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Issued {formatDate(inv.issueDate)} · Due {formatDate(inv.dueDate)}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px] shrink-0", statusClass(inv.status))}
                    >
                      {inv.status}
                    </Badge>
                  </div>

                  {renderLatestProofStatus(inv)}

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/50 text-xs">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Total</p>
                      <p className="font-mono font-semibold">
                        {formatCurrency(inv.totalAmount, inv.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Paid</p>
                      <p className="font-mono text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(inv.paidAmount, inv.currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground">Due</p>
                      <p
                        className={cn(
                          "font-mono font-semibold",
                          inv.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                        )}
                      >
                        {formatCurrency(inv.dueAmount, inv.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    {inv.dueAmount > 0 && inv.status !== "VOID" && inv.status !== "PAID" && (
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-xs cursor-pointer"
                        onClick={() => setProofTarget(inv)}
                      >
                        <Upload className="h-3.5 w-3.5 mr-1" /> Submit Proof
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs cursor-pointer"
                      onClick={() => setViewing(inv)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs cursor-pointer"
                      disabled={pdfBusyId === inv.id}
                      onClick={() => void handleDownloadPdf(inv, "invoice")}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    {inv.paidAmount > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs cursor-pointer"
                        disabled={pdfBusyId === inv.id}
                        onClick={() => void handleDownloadPdf(inv, "receipt")}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden md:block bg-card/60 border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40">
              <CardTitle className="text-sm font-semibold">
                All Invoices ({invoices.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Click any invoice to view line items, download PDFs, or check payment proof status.
              </CardDescription>
            </CardHeader>
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                    Invoice #
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                    Service / Subject
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                    Issue / Due
                  </TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                    Total
                  </TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                    Paid
                  </TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                    Remaining Due
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                    Status &amp; Verification
                  </TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pager.pageItems.map((inv) => (
                  <TableRow
                    key={inv.id}
                    onClick={() => setViewing(inv)}
                    className="cursor-pointer hover:bg-muted/40 transition-colors"
                  >
                    <TableCell className="font-mono text-xs font-semibold">
                      {inv.invoiceNumber}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{inv.title}</div>
                      {inv.serviceName && (
                        <div className="text-xs text-muted-foreground">{inv.serviceName}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div>{formatDate(inv.issueDate)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        Due {formatDate(inv.dueDate)}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold whitespace-nowrap">
                      {formatCurrency(inv.totalAmount, inv.currency)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {formatCurrency(inv.paidAmount, inv.currency)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-mono text-xs font-semibold whitespace-nowrap",
                        inv.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                      )}
                    >
                      {formatCurrency(inv.dueAmount, inv.currency)}
                    </TableCell>
                    <TableCell className="space-y-1">
                      <Badge
                        variant="outline"
                        className={cn("text-[10px]", statusClass(inv.status))}
                      >
                        {inv.status}
                      </Badge>
                      {renderLatestProofStatus(inv)}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        {inv.dueAmount > 0 && inv.status !== "VOID" && inv.status !== "PAID" && (
                          <Button
                            size="sm"
                            className="h-7 px-2.5 text-xs shadow-elegant gradient-primary cursor-pointer"
                            onClick={() => setProofTarget(inv)}
                          >
                            <Upload className="h-3.5 w-3.5 mr-1" /> Submit Proof
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          onClick={() => setViewing(inv)}
                          aria-label="View invoice breakdown"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 cursor-pointer"
                          disabled={pdfBusyId === inv.id}
                          onClick={() => void handleDownloadPdf(inv, "invoice")}
                          aria-label="Download Invoice PDF"
                          title="Download Invoice PDF"
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        {inv.paidAmount > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 cursor-pointer"
                            disabled={pdfBusyId === inv.id}
                            onClick={() => void handleDownloadPdf(inv, "receipt")}
                            aria-label="Download Receipt PDF"
                            title="Download Receipt PDF"
                          >
                            <Receipt className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}

      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        className="mt-3"
      />

      {/* Invoice Details Modal */}
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setViewing(null);
        }}
      >
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto p-5 rounded-2xl space-y-3">
          {viewing && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle className="font-mono text-lg">{viewing.invoiceNumber}</DialogTitle>
                    <DialogDescription className="text-xs mt-0.5">
                      {viewing.title} · Issued {formatDate(viewing.issueDate)} · Due{" "}
                      {formatDate(viewing.dueDate)}
                    </DialogDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn("text-[10px] shrink-0", statusClass(viewing.status))}
                  >
                    {viewing.status}
                  </Badge>
                </div>
              </DialogHeader>

              <div className="rounded-xl border border-border/50 overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow>
                      <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                        Description
                      </TableHead>
                      <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                        Qty
                      </TableHead>
                      <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                        Amount
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewing.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell className="text-xs">{it.description}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {it.quantity}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-medium">
                          {formatCurrency(it.lineTotal, viewing.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* v1 Financial Summary Totals */}
              <div className="rounded-xl border border-border/50 bg-muted/20 p-3.5 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Amount</span>
                  <span className="font-mono font-semibold">
                    {formatCurrency(viewing.totalAmount, viewing.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paid Amount</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                    {formatCurrency(viewing.paidAmount, viewing.currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border/50 pt-1.5 text-sm font-bold">
                  <span>Balance Due</span>
                  <span
                    className={cn(
                      "font-mono",
                      viewing.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {formatCurrency(viewing.dueAmount, viewing.currency)}
                  </span>
                </div>
              </div>

              {viewing.payments.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Payment History
                  </p>
                  {viewing.payments.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-border/50 bg-card/45 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold">
                          {formatCurrency(p.amount, p.currency)} · {p.method.replace(/_/g, " ")}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", statusClass(p.verificationStatus))}
                        >
                          {p.verificationStatus}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {p.trxId ? `TrxID: ${p.trxId} · ` : ""}
                        {formatDateTime(p.paidAt)}
                      </p>
                      {p.rejectionReason && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                          Reason: {p.rejectionReason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border/40">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pdfBusyId === viewing.id}
                  onClick={() => void handleDownloadPdf(viewing, "invoice")}
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Download Invoice PDF
                </Button>
                {viewing.paidAmount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pdfBusyId === viewing.id}
                    onClick={() => void handleDownloadPdf(viewing, "receipt")}
                  >
                    <Receipt className="h-3.5 w-3.5 mr-1.5" />
                    Receipt PDF
                  </Button>
                )}
                {viewing.dueAmount > 0 && viewing.status !== "VOID" && viewing.status !== "PAID" && (
                  <Button
                    type="button"
                    size="sm"
                    className="shadow-elegant gradient-primary"
                    onClick={() => {
                      const target = viewing;
                      setViewing(null);
                      setProofTarget(target);
                    }}
                  >
                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                    Submit Payment Proof
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <PaymentProofSheet
        invoice={proofTarget}
        open={Boolean(proofTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setProofTarget(null);
        }}
        onSubmitted={() => void refreshInvoices()}
      />
    </div>
  );
}
