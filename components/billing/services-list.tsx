"use client";

import Link from "next/link";
import { Banknote, Edit, KeyRound, ListChecks, Receipt } from "lucide-react";
import type { SerializedClientService } from "@/app/actions/billing-services";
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
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { cn } from "@/lib/utils";

function licenseBadgeClass(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "WARNING":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "GRACE":
      return "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
    case "SUSPENDED":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function renderScheduleText(svc: SerializedClientService): string {
  if (svc.billingType === "INSTALLMENT") {
    const paid = svc.installments.filter((i) => i.status === "PAID").length;
    return `${paid}/${svc.installments.length} Paid`;
  }
  return svc.nextBillingDate ? formatDate(svc.nextBillingDate) : "One-time";
}

interface ServicesListProps {
  services: SerializedClientService[];
  viewMode?: "card" | "list";
  onEdit: (svc: SerializedClientService) => void;
  onManageInstallments: (svc: SerializedClientService) => void;
  onGenerateInvoice: (svc: SerializedClientService) => void;
}

export function ServicesList({
  services,
  viewMode = "list",
  onEdit,
  onManageInstallments,
  onGenerateInvoice,
}: ServicesListProps) {
  const pager = usePagination(services, 20);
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
        {pager.pageItems.map((svc) => (
          <Card
            key={svc.id}
            className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12"
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{svc.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {svc.clientName} ·{" "}
                    <span className="capitalize">{svc.serviceType.replace(/_/g, " ")}</span>
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] shrink-0">
                  {svc.billingType === "RECURRING" && svc.billingCycle
                    ? svc.billingCycle.replace(/_/g, " ")
                    : svc.billingType.replace(/_/g, " ")}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border/50 text-xs">
                <div>
                  <p className="text-[10px] text-muted-foreground">Amount</p>
                  <p className="font-mono font-semibold">
                    {formatCurrency(svc.amount, svc.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Due</p>
                  <Link
                    href={`/finance/invoices?serviceId=${svc.id}`}
                    className={cn(
                      "font-mono font-semibold hover:underline",
                      svc.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    )}
                  >
                    {formatCurrency(svc.dueAmount, svc.currency)}
                  </Link>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Schedule</p>
                  <p className="font-medium">{renderScheduleText(svc)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground">License</p>
                  {svc.softwareInstance ? (
                    <Link href={`/billing/licenses?serviceId=${svc.id}`}>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] cursor-pointer",
                          licenseBadgeClass(svc.softwareInstance.status)
                        )}
                      >
                        {svc.softwareInstance.status}
                      </Badge>
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Unlinked</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                {svc.billingType === "INSTALLMENT" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs cursor-pointer"
                    onClick={() => onManageInstallments(svc)}
                  >
                    <ListChecks className="h-3.5 w-3.5 mr-1" /> Installments
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs cursor-pointer"
                      onClick={() => onGenerateInvoice(svc)}
                    >
                      <Receipt className="h-3.5 w-3.5 mr-1" /> Invoice Now
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-7 px-2.5 text-xs border-primary/25 text-primary hover:bg-primary/10 cursor-pointer"
                    >
                      <Link href={`/finance/invoices?serviceId=${svc.id}`}>
                        Invoices ({svc.invoicesCount})
                      </Link>
                    </Button>
                    {svc.latestInvoice &&
                      svc.latestInvoice.dueAmount > 0 &&
                      svc.latestInvoice.status !== "PAID" && (
                        <Button
                          size="sm"
                          asChild
                          className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        >
                          <Link
                            href={`/finance/invoices/${svc.latestInvoice.id}/print?template=official_receipt&pay=1`}
                          >
                            <Banknote className="h-3.5 w-3.5 mr-1" /> Pay
                          </Link>
                        </Button>
                      )}
                  </>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => onEdit(svc)}
                >
                  <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
                  <Link href={`/billing/licenses?serviceId=${svc.id}`}>
                    <KeyRound className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop Table */}
      <Card
        className={
          viewMode === "list"
            ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
            : "hidden"
        }
      >
        <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
          <CardTitle className="text-base">Billing Services ({services.length})</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="hover:bg-muted/30">
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Client
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Service &amp; Type
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Billing
              </TableHead>
              <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                Amount
              </TableHead>
              <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                Due
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Next Billing / Progress
              </TableHead>
              <TableHead className="text-center text-[10px] font-semibold uppercase tracking-wider">
                Grace
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                License
              </TableHead>
              <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pager.pageItems.map((svc) => (
              <TableRow key={svc.id} className="hover:bg-muted/20 transition-colors">
                <TableCell className="font-medium text-xs max-w-[160px] truncate">
                  {svc.clientName}
                </TableCell>
                <TableCell>
                  <div className="font-medium text-sm">{svc.name}</div>
                  <div className="text-[11px] text-muted-foreground capitalize">
                    {svc.serviceType.replace(/_/g, " ")} · {svc.status}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-[10px]">
                    {svc.billingType === "RECURRING" && svc.billingCycle
                      ? svc.billingCycle.replace(/_/g, " ")
                      : svc.billingType.replace(/_/g, " ")}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold whitespace-nowrap">
                  {formatCurrency(svc.amount, svc.currency)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold whitespace-nowrap">
                  <Link
                    href={`/finance/invoices?serviceId=${svc.id}`}
                    className={cn(
                      "hover:underline",
                      svc.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    )}
                    title="View linked invoices for this service"
                  >
                    {formatCurrency(svc.dueAmount, svc.currency)}
                  </Link>
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {renderScheduleText(svc)}
                </TableCell>
                <TableCell className="text-center text-xs font-mono">
                  {svc.graceDays}d
                </TableCell>
                <TableCell>
                  {svc.softwareInstance ? (
                    <Link href={`/billing/licenses?serviceId=${svc.id}`}>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] cursor-pointer",
                          licenseBadgeClass(svc.softwareInstance.status)
                        )}
                      >
                        {svc.softwareInstance.status}
                      </Badge>
                    </Link>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    {svc.billingType === "INSTALLMENT" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs cursor-pointer"
                        onClick={() => onManageInstallments(svc)}
                      >
                        <ListChecks className="h-3.5 w-3.5 mr-1" /> Schedule
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs cursor-pointer"
                          onClick={() => onGenerateInvoice(svc)}
                        >
                          <Receipt className="h-3.5 w-3.5 mr-1" /> Invoice Now
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="h-7 px-2 text-xs border-primary/25 text-primary hover:bg-primary/10 cursor-pointer"
                        >
                          <Link href={`/finance/invoices?serviceId=${svc.id}`}>
                            Invoices ({svc.invoicesCount})
                          </Link>
                        </Button>
                        {svc.latestInvoice &&
                          svc.latestInvoice.dueAmount > 0 &&
                          svc.latestInvoice.status !== "PAID" && (
                            <Button
                              size="sm"
                              asChild
                              className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                              <Link
                                href={`/finance/invoices/${svc.latestInvoice.id}/print?template=official_receipt&pay=1`}
                              >
                                <Banknote className="h-3.5 w-3.5 mr-1" /> Pay
                              </Link>
                            </Button>
                          )}
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      onClick={() => onEdit(svc)}
                      aria-label="Edit service"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      asChild
                      aria-label="Manage software license"
                    >
                      <Link href={`/billing/licenses?serviceId=${svc.id}`}>
                        <KeyRound className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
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
