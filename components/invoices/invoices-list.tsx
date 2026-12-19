"use client";

import { Banknote, Download, Eye, Receipt } from "lucide-react";
import type { SerializedInvoiceListItem } from "@/app/actions/invoices";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { RecordPaymentTarget } from "./record-payment-dialog";

export function invoiceStatusBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "PARTIAL":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "SENT":
      return "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30";
    case "VOID":
      return "bg-muted text-muted-foreground border-border line-through";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

interface InvoicesListProps {
  invoices: SerializedInvoiceListItem[];
  downloadingId: string | null;
  onView: (invoiceId: string) => void;
  onRecordPayment: (target: RecordPaymentTarget) => void;
  onDownloadInvoicePdf: (invoiceId: string) => void;
  onDownloadReceiptPdf: (invoiceId: string) => void;
}

export function InvoicesList({
  invoices,
  downloadingId,
  onView,
  onRecordPayment,
  onDownloadInvoicePdf,
  onDownloadReceiptPdf,
}: InvoicesListProps) {
  return (
    <>
      {/* Mobile Stacked Cards */}
      <div className="md:hidden space-y-3">
        {invoices.map((inv) => (
          <Card
            key={inv.id}
            className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/65 border border-border/50"
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold">{inv.invoiceNumber}</span>
                    {inv.pendingPaymentsCount > 0 && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-500/15 text-amber-600 border-amber-500/30"
                      >
                        {inv.pendingPaymentsCount} Proof
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm font-semibold truncate">{inv.clientName}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {inv.serviceName || inv.title}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn("text-[10px] shrink-0", invoiceStatusBadgeClass(inv.status))}
                >
                  {inv.status}
                </Badge>
              </div>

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

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Issued {formatDate(inv.issueDate)}</span>
                <span>Due {formatDate(inv.dueDate)}</span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => onView(inv.id)}
                >
                  <Eye className="h-3.5 w-3.5 mr-1" /> Details
                </Button>
                {inv.dueAmount > 0 && inv.status !== "VOID" && inv.status !== "PAID" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs cursor-pointer"
                    onClick={() =>
                      onRecordPayment({
                        id: inv.id,
                        invoiceNumber: inv.invoiceNumber,
                        clientName: inv.clientName,
                        currency: inv.currency,
                        dueAmount: inv.dueAmount,
                      })
                    }
                  >
                    <Banknote className="h-3.5 w-3.5 mr-1" /> Pay
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  disabled={downloadingId === inv.id}
                  onClick={() => onDownloadInvoicePdf(inv.id)}
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
                {inv.paidAmount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs cursor-pointer"
                    disabled={downloadingId === inv.id}
                    onClick={() => onDownloadReceiptPdf(inv.id)}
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
      <Card className="hidden md:block bg-card/45 border-border/50 shadow-sm overflow-hidden">
        <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
          <CardTitle className="text-base">All invoices ({invoices.length})</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Number</TableHead>
              <TableHead>Client &amp; Service</TableHead>
              <TableHead>Issue / Due</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((inv) => (
              <TableRow
                key={inv.id}
                onClick={() => onView(inv.id)}
                className="cursor-pointer hover:bg-muted/20 transition-colors"
              >
                <TableCell>
                  <div className="font-mono text-xs font-semibold">{inv.invoiceNumber}</div>
                  {inv.pendingPaymentsCount > 0 && (
                    <Badge
                      variant="outline"
                      className="mt-1 text-[10px] bg-amber-500/15 text-amber-600 border-amber-500/30"
                    >
                      {inv.pendingPaymentsCount} Pending Proof
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="font-medium text-sm">{inv.clientName}</div>
                  <div className="text-xs text-muted-foreground truncate max-w-[210px]">
                    {inv.serviceName || inv.title}
                  </div>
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
                <TableCell>
                  <Badge
                    variant="outline"
                    className={cn("capitalize text-[10px]", invoiceStatusBadgeClass(inv.status))}
                  >
                    {inv.status.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      onClick={() => onView(inv.id)}
                      aria-label="View invoice details"
                      title="View Details"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {inv.dueAmount > 0 && inv.status !== "VOID" && inv.status !== "PAID" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-emerald-600 hover:text-emerald-600 cursor-pointer"
                        onClick={() =>
                          onRecordPayment({
                            id: inv.id,
                            invoiceNumber: inv.invoiceNumber,
                            clientName: inv.clientName,
                            currency: inv.currency,
                            dueAmount: inv.dueAmount,
                          })
                        }
                        aria-label="Record payment"
                        title="Record Payment"
                      >
                        <Banknote className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      disabled={downloadingId === inv.id}
                      onClick={() => onDownloadInvoicePdf(inv.id)}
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
                        disabled={downloadingId === inv.id}
                        onClick={() => onDownloadReceiptPdf(inv.id)}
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
  );
}
