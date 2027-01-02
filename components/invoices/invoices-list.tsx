"use client";

import Link from "next/link";
import { Banknote, Download, Eye, Link2, Pencil, Printer, Receipt } from "lucide-react";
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
import { formatCurrency, formatDate, initials } from "@/lib/format";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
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

function invoiceStatusDotClass(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500";
    case "OVERDUE":
      return "bg-rose-500";
    case "PARTIAL":
      return "bg-amber-500";
    case "SENT":
      return "bg-blue-500";
    default:
      return "bg-muted-foreground/60";
  }
}

interface InvoicesListProps {
  invoices: SerializedInvoiceListItem[];
  clientsWithServices?: Set<string>;
  viewMode?: "card" | "list";
  heading?: string;
  downloadingId: string | null;
  onView: (invoiceId: string) => void;
  onEdit: (invoiceId: string) => void;
  onRecordPayment: (target: RecordPaymentTarget) => void;
  onDownloadInvoicePdf: (invoiceId: string) => void;
  onDownloadReceiptPdf: (invoiceId: string) => void;
}

export function InvoicesList({
  invoices,
  clientsWithServices,
  viewMode = "list",
  heading = "All invoices",
  downloadingId,
  onView,
  onEdit,
  onRecordPayment,
  onDownloadInvoicePdf,
  onDownloadReceiptPdf,
}: InvoicesListProps) {
  const pager = usePagination(invoices, 20);
  return (
    <div className="space-y-3">
      {/* Mobile Stacked Cards / Desktop Card Grid */}
      <div
        className={
          viewMode === "card"
            ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
            : "grid grid-cols-1 gap-3 md:hidden"
        }
      >
        {pager.pageItems.map((inv) => {
          const paidPct =
            inv.totalAmount > 0
              ? Math.min(100, Math.round((inv.paidAmount / inv.totalAmount) * 100))
              : 0;
          return (
            <Card
              key={inv.id}
              className="group overflow-hidden rounded-2xl transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/65 border border-border/60"
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary text-xs font-bold">
                      {initials(inv.clientName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold">{inv.invoiceNumber}</span>
                        {inv.pendingPaymentsCount > 0 && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                          >
                            {inv.pendingPaymentsCount} Proof
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-semibold truncate">{inv.clientName}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {inv.serviceId && inv.serviceName ? (
                          <Link
                            href={`/billing/services?serviceId=${inv.serviceId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15 transition-colors"
                          >
                            <Link2 className="h-2.5 w-2.5" />
                            {inv.serviceName}
                          </Link>
                        ) : (
                          <>
                            <span className="text-xs text-muted-foreground truncate">
                              {inv.title}
                            </span>
                            {clientsWithServices?.has(inv.clientId) && inv.status !== "VOID" && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-dashed text-amber-600 dark:text-amber-400 border-amber-500/40 px-1.5 py-0"
                              >
                                Unlinked
                              </Badge>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "inline-flex items-center gap-1.5 text-[10px] shrink-0 rounded-full px-2.5 py-0.5",
                      invoiceStatusBadgeClass(inv.status)
                    )}
                  >
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", invoiceStatusDotClass(inv.status))}
                    />
                    {inv.status}
                  </Badge>
                </div>

                <div className="rounded-xl bg-muted/35 p-3 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Total
                      </p>
                      <p className="font-mono tabular-nums font-semibold mt-0.5">
                        {formatCurrency(inv.totalAmount, inv.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Paid
                      </p>
                      <p className="font-mono tabular-nums font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {formatCurrency(inv.paidAmount, inv.currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Due
                      </p>
                      <p
                        className={cn(
                          "font-mono tabular-nums font-semibold mt-0.5",
                          inv.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                        )}
                      >
                        {formatCurrency(inv.dueAmount, inv.currency)}
                      </p>
                    </div>
                  </div>
                  {inv.totalAmount > 0 && inv.status !== "VOID" && (
                    <div className="h-1.5 w-full rounded-full bg-background/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Issued {formatDate(inv.issueDate)}</span>
                  <span>Due {formatDate(inv.dueDate)}</span>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border/50">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                    onClick={() => onView(inv.id)}
                  >
                    <Eye className="h-3.5 w-3.5 mr-1" /> Details
                  </Button>
                  {inv.dueAmount > 0 && inv.status !== "VOID" && inv.status !== "PAID" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 rounded-lg text-xs text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10 cursor-pointer"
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
                  {inv.status !== "PAID" && inv.status !== "VOID" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                      onClick={() => onEdit(inv.id)}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                    </Button>
                  )}
                  <Button
                    asChild
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer"
                  >
                    <Link
                      href={`/finance/invoices/${inv.id}/print`}
                      aria-label="Open A4 Studio"
                      title="Open A4 Studio"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer"
                    disabled={downloadingId === inv.id}
                    onClick={() => onDownloadInvoicePdf(inv.id)}
                    aria-label="Download Invoice PDF"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  {inv.paidAmount > 0 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer"
                      disabled={downloadingId === inv.id}
                      onClick={() => onDownloadReceiptPdf(inv.id)}
                      aria-label="Download Receipt PDF"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Desktop Table */}
      <Card
        className={
          viewMode === "list"
            ? "hidden md:block rounded-2xl bg-card/60 border-border/60 shadow-sm overflow-hidden"
            : "hidden"
        }
      >
        <CardHeader className="py-3.5 px-5 border-b border-border/50 bg-muted/20">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Receipt className="h-4 w-4" />
              </div>
              <CardTitle className="text-base font-semibold tracking-tight">{heading}</CardTitle>
              <Badge
                variant="outline"
                className="rounded-full bg-background/80 border-border/60 text-[11px] font-mono tabular-nums px-2 py-0"
              >
                {invoices.length}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground hidden lg:block">
              Click any row to inspect details &amp; payment history
            </p>
          </div>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/35 hover:bg-muted/35 border-b border-border/50">
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10 pl-5">
                Number
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10">
                Client &amp; Service
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10">
                Issue / Due
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10 text-right">
                Total
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10 text-right">
                Paid
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10 text-right">
                Balance
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10">
                Status
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground h-10 text-right pr-5">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pager.pageItems.map((inv) => {
              const paidPct =
                inv.totalAmount > 0
                  ? Math.min(100, Math.round((inv.paidAmount / inv.totalAmount) * 100))
                  : 0;
              return (
                <TableRow
                  key={inv.id}
                  onClick={() => onView(inv.id)}
                  className="group cursor-pointer border-b border-border/40 last:border-b-0 hover:bg-primary/[0.035] transition-colors"
                >
                  <TableCell className="pl-5 py-3.5">
                    <span className="inline-flex items-center rounded-lg bg-muted/60 border border-border/50 px-2 py-0.5 font-mono text-xs font-semibold group-hover:border-primary/30 group-hover:bg-primary/[0.06] group-hover:text-primary transition-colors">
                      {inv.invoiceNumber}
                    </span>
                    {inv.pendingPaymentsCount > 0 && (
                      <div className="mt-1">
                        <Badge
                          variant="outline"
                          className="text-[10px] rounded-full px-2 py-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                        >
                          {inv.pendingPaymentsCount} Pending Proof
                        </Badge>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary text-[11px] font-bold">
                        {initials(inv.clientName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-sm leading-tight truncate max-w-[260px]">
                          {inv.clientName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 max-w-[280px]">
                          {inv.serviceId && inv.serviceName ? (
                            <Link
                              href={`/billing/services?serviceId=${inv.serviceId}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15 transition-colors"
                            >
                              <Link2 className="h-2.5 w-2.5" />
                              {inv.serviceName}
                            </Link>
                          ) : (
                            <>
                              <span className="text-xs text-muted-foreground truncate">
                                {inv.title}
                              </span>
                              {clientsWithServices?.has(inv.clientId) && inv.status !== "VOID" && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] border-dashed text-amber-600 dark:text-amber-400 border-amber-500/40 px-1.5 py-0"
                                >
                                  Unlinked
                                </Badge>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap py-3.5">
                    <div className="font-medium text-foreground/90">
                      {formatDate(inv.issueDate)}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Due {formatDate(inv.dueDate)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap py-3.5">
                    {formatCurrency(inv.totalAmount, inv.currency)}
                  </TableCell>
                  <TableCell className="text-right py-3.5 whitespace-nowrap">
                    <div className="font-mono tabular-nums text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(inv.paidAmount, inv.currency)}
                    </div>
                    {inv.totalAmount > 0 && inv.status !== "VOID" && (
                      <div className="ml-auto mt-1 h-1 w-14 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                          style={{ width: `${paidPct}%` }}
                        />
                      </div>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap py-3.5",
                      inv.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                    )}
                  >
                    {formatCurrency(inv.dueAmount, inv.currency)}
                  </TableCell>
                  <TableCell className="py-3.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "inline-flex items-center gap-1.5 capitalize text-[11px] font-medium rounded-full px-2.5 py-0.5",
                        invoiceStatusBadgeClass(inv.status)
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          invoiceStatusDotClass(inv.status)
                        )}
                      />
                      {inv.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right pr-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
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
                          className="h-8 w-8 rounded-lg text-emerald-600 hover:bg-emerald-500/15 hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-400 cursor-pointer transition-colors"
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
                      {inv.status !== "PAID" && inv.status !== "VOID" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
                          onClick={() => onEdit(inv.id)}
                          aria-label="Edit invoice"
                          title="Edit Invoice"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
                      >
                        <Link
                          href={`/finance/invoices/${inv.id}/print`}
                          aria-label="Open A4 Invoice Studio"
                          title="Open A4 Invoice Studio"
                        >
                          <Printer className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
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
                          className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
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
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
      />
    </div>
  );
}
