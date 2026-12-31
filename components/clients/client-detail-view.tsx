"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Bell,
  Building2,
  CreditCard,
  Edit,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveClient,
  getClientById,
  updateClient,
  type SerializedClientDetail,
} from "@/app/actions/clients";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ClientFormSheet } from "./client-form-sheet";

function statusBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "PAID":
    case "VERIFIED":
    case "SIGNED":
    case "COMPLETED":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
    case "SUSPENDED":
    case "ARCHIVED":
    case "REJECTED":
    case "CANCELLED":
    case "TERMINATED":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "PARTIAL":
    case "PENDING":
    case "WARNING":
    case "GRACE":
    case "ON_HOLD":
    case "INACTIVE":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "SENT":
    case "PLANNING":
    case "DRAFT":
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function ClientDetailView({
  initialClient,
  existingCategories,
}: {
  initialClient: SerializedClientDetail;
  existingCategories: string[];
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<SerializedClientDetail>(initialClient);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [todayUtcMs] = useState(() =>
    Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)
  );

  const invoicePager = usePagination(detail.recentInvoices, 20);
  const paymentPager = usePagination(detail.recentPayments, 20);

  const refresh = async () => {
    const res = await getClientById(detail.id);
    if (res.ok) {
      setDetail(res.data);
    } else {
      toast.error(res.error);
    }
    router.refresh();
  };

  const handleArchive = async () => {
    setMutating(true);
    try {
      const res = await archiveClient(detail.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${detail.companyName} archived.`);
      setConfirmArchive(false);
      await refresh();
    } finally {
      setMutating(false);
    }
  };

  const handleRestore = async () => {
    setMutating(true);
    try {
      const res = await updateClient({ id: detail.id, status: "active" });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${detail.companyName} restored to active.`);
      await refresh();
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Building2 className="h-5 w-5" />}
        title={detail.companyName}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className={cn("capitalize text-xs", statusBadgeClass(detail.status))}
            >
              {detail.status}
            </Badge>
            {detail.category && (
              <Badge
                variant="outline"
                className="capitalize text-xs bg-primary/10 text-primary border-primary/20"
              >
                {detail.category.replace(/_/g, " ")}
              </Badge>
            )}
          </div>
        }
        description={
          <span>
            Primary contact: <strong className="text-foreground font-medium">{detail.name}</strong>
            {detail.contactPerson && detail.contactPerson !== detail.name
              ? ` · ${detail.contactPerson}`
              : ""}
            {` · ${detail.currency}`}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              asChild
              className="rounded-xl bg-background/80 cursor-pointer"
            >
              <Link href="/clients">
                <ArrowLeft className="h-4 w-4" /> Back
              </Link>
            </Button>
            {detail.status !== "archived" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmArchive(true)}
                className="rounded-xl border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Archive className="h-4 w-4" /> Archive
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={mutating}
                onClick={() => void handleRestore()}
                className="rounded-xl border-emerald-500/25 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" /> Restore
              </Button>
            )}
            <Button
              type="button"
              onClick={() => setEditOpen(true)}
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 rounded-xl font-semibold cursor-pointer"
            >
              <Edit className="h-4 w-4" /> Edit Client
            </Button>
          </div>
        }
      />

      {/* Financial & Operational KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm">
          <CardContent className="p-4 flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Invoiced
              </p>
              <p className="text-xl font-bold font-mono truncate">
                {formatCurrency(detail.totals.totalInvoiced, detail.currency)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {detail.recentInvoices.length} total invoices
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
              <Receipt className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm">
          <CardContent className="p-4 flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Paid
              </p>
              <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 truncate">
                {formatCurrency(detail.totals.totalPaid, detail.currency)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {detail.recentPayments.length} payments recorded
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm">
          <CardContent className="p-4 flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Outstanding Due
              </p>
              <p className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 truncate">
                {formatCurrency(detail.totals.totalDue, detail.currency)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {detail.totals.pendingProofsCount > 0
                  ? `${detail.totals.pendingProofsCount} pending proofs`
                  : "All proofs verified"}
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
              <CreditCard className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm">
          <CardContent className="p-4 flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Services
              </p>
              <p className="text-xl font-bold font-mono">{detail.services.length}</p>
              <p className="text-[11px] text-muted-foreground">
                {detail.activeServicesCount} active
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0">
              <CreditCard className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        {(() => {
          const sortedDomains = [...detail.domains].sort(
            (a, b) => Date.parse(a.renewalDate) - Date.parse(b.renewalDate)
          );
          const primaryDomain = sortedDomains[0] ?? null;
          const domainHref = primaryDomain
            ? `/domains?domain=${encodeURIComponent(primaryDomain.domainName)}`
            : `/domains?clientId=${encodeURIComponent(detail.id)}`;
          const daysLeft = primaryDomain
            ? Math.ceil(
                (Date.parse(`${primaryDomain.renewalDate.slice(0, 10)}T00:00:00.000Z`) -
                  todayUtcMs) /
                  86400000
              )
            : null;
          const isUrgent = daysLeft !== null && daysLeft <= 30;
          const isExpired = daysLeft !== null && daysLeft < 0;

          return (
            <Link
              href={domainHref}
              className="col-span-2 lg:col-span-1 block group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
              title={
                primaryDomain
                  ? `Open ${primaryDomain.domainName} in Domain Tracker`
                  : "Open Domain Tracker for this client"
              }
            >
              <Card
                className={cn(
                  "h-full bg-card/75 cnit-glow-surface shadow-sm transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md",
                  isExpired
                    ? "border-rose-500/35 group-hover:border-rose-500/60"
                    : isUrgent
                      ? "border-amber-500/35 group-hover:border-amber-500/60"
                      : "border-primary/12 group-hover:border-primary/40"
                )}
              >
                <CardContent className="p-4 flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {detail.domains.length > 1
                        ? `Domains (${detail.domains.length})`
                        : "Domain"}
                    </p>
                    {primaryDomain ? (
                      <>
                        <p className="text-sm font-bold truncate group-hover:text-primary transition-colors">
                          {primaryDomain.domainName}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          Renews {formatDate(primaryDomain.renewalDate)}
                          {daysLeft !== null && (
                            <span
                              className={cn(
                                "ml-1 font-semibold",
                                isExpired
                                  ? "text-rose-600 dark:text-rose-400"
                                  : isUrgent
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                              )}
                            >
                              · {isExpired ? `Expired` : `${daysLeft}d left`}
                            </span>
                          )}
                        </p>
                        <p className="text-[10.5px] text-muted-foreground truncate">
                          {primaryDomain.price !== null
                            ? `${formatCurrency(primaryDomain.price, primaryDomain.currency)}`
                            : primaryDomain.registrar || "Tracked domain"}
                          {primaryDomain.autoRenew ? " · Auto-renew" : ""}
                          {detail.domains.length > 1
                            ? ` · +${detail.domains.length - 1} more`
                            : ""}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-base font-bold text-muted-foreground group-hover:text-foreground transition-colors">
                          No Domain
                        </p>
                        <p className="text-[11px] text-muted-foreground group-hover:text-primary transition-colors">
                          Open Domain Tracker →
                        </p>
                      </>
                    )}
                  </div>
                  <div
                    className={cn(
                      "h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105",
                      isExpired
                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                        : isUrgent
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                          : "bg-primary/10 text-primary border-primary/20"
                    )}
                  >
                    <Globe className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })()}
      </div>

      {/* Profile / Contact Details Card */}
      <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Contact &amp; Account Details</CardTitle>
          <CardDescription className="text-xs">
            Direct contact information, billing address, tax/registration, and account notes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-3 min-w-0">
              <Mail className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</p>
                <p className="font-medium truncate">{detail.email || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-3 min-w-0">
              <Phone className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Phone</p>
                <p className="font-medium truncate">{detail.phone || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-3 min-w-0">
              <MessageSquare className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">WhatsApp</p>
                <p className="font-medium truncate">{detail.whatsapp || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-3 min-w-0 sm:col-span-2">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Billing Address
                </p>
                <p className="font-medium break-words">{detail.address || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-3 min-w-0">
              <Globe className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Website / VAT-BIN
                </p>
                <p className="font-medium truncate">
                  {detail.website || detail.vatBin || "—"}
                </p>
              </div>
            </div>
          </div>

          {detail.notes && (
            <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3.5 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary mb-1">
                Internal Notes
              </p>
              <p className="whitespace-pre-line text-foreground/90">{detail.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detailed Tabs */}
      <Tabs defaultValue="invoices" className="space-y-4">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[780px] md:grid-cols-5 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
            <TabsTrigger
              value="invoices"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <Receipt className="h-4 w-4" /> Invoices ({detail.recentInvoices.length})
            </TabsTrigger>
            <TabsTrigger
              value="payments"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <Wallet className="h-4 w-4" /> Payments ({detail.recentPayments.length})
            </TabsTrigger>
            <TabsTrigger
              value="services"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <CreditCard className="h-4 w-4" /> Services ({detail.services.length})
            </TabsTrigger>
            <TabsTrigger
              value="projects"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <FolderKanban className="h-4 w-4" /> Projects ({detail.projects.length})
            </TabsTrigger>
            <TabsTrigger
              value="assets"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <Globe className="h-4 w-4" /> More (
              {detail.domains.length + detail.agreements.length + detail.reminders.length})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Invoices Tab */}
        <TabsContent value="invoices" className="outline-none space-y-3">
          <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Invoice History</CardTitle>
              <Button variant="outline" size="sm" asChild className="rounded-lg cursor-pointer">
                <Link href="/finance/invoices" className="cursor-pointer">
                  Manage Invoices
                </Link>
              </Button>
            </CardHeader>
            {detail.recentInvoices.length === 0 ? (
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No invoices generated for this client yet.
              </CardContent>
            ) : (
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow className="hover:bg-muted/30">
                    <TableHead>Number</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Studio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoicePager.pageItems.map((inv) => {
                    const balance = Math.max(0, inv.totalAmount - inv.paidAmount);
                    return (
                      <TableRow key={inv.id} className="hover:bg-muted/20">
                        <TableCell className="font-mono text-xs font-semibold">
                          {inv.invoiceNumber}
                        </TableCell>
                        <TableCell className="text-sm">{inv.title}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(inv.dueDate)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">
                          {formatCurrency(inv.totalAmount, inv.currency)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(inv.paidAmount, inv.currency)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs font-semibold",
                            balance > 0 ? "text-rose-600 dark:text-rose-400" : ""
                          )}
                        >
                          {formatCurrency(balance, inv.currency)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px]", statusBadgeClass(inv.status))}
                          >
                            {inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" asChild className="h-8 w-8 cursor-pointer">
                            <Link
                              href={`/finance/invoices/${inv.id}/print`}
                              title="Open A4 Invoice Studio"
                              className="cursor-pointer"
                            >
                              <Printer className="h-4 w-4" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
          <DataPagination
            page={invoicePager.page}
            totalPages={invoicePager.totalPages}
            totalItems={invoicePager.totalItems}
            startIndex={invoicePager.startIndex}
            endIndex={invoicePager.endIndex}
            onPageChange={invoicePager.setPage}
          />
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments" className="outline-none space-y-3">
          <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40">
              <CardTitle className="text-base">Payment History</CardTitle>
            </CardHeader>
            {detail.recentPayments.length === 0 ? (
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No payments recorded for this client yet.
              </CardContent>
            ) : (
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow className="hover:bg-muted/30">
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Trx ID</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Verification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentPager.pageItems.map((p) => (
                    <TableRow key={p.id} className="hover:bg-muted/20">
                      <TableCell className="font-mono text-xs font-semibold">
                        {p.invoiceNumber}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(p.paidAt)}
                      </TableCell>
                      <TableCell className="text-xs capitalize">
                        {p.method.replace(/_/g, " ")}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {p.trxId || "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(p.amount, p.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", statusBadgeClass(p.verificationStatus))}
                        >
                          {p.verificationStatus}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
          <DataPagination
            page={paymentPager.page}
            totalPages={paymentPager.totalPages}
            totalItems={paymentPager.totalItems}
            startIndex={paymentPager.startIndex}
            endIndex={paymentPager.endIndex}
            onPageChange={paymentPager.setPage}
          />
        </TabsContent>

        {/* Services Tab */}
        <TabsContent value="services" className="outline-none">
          <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Configured Services</CardTitle>
              <Button variant="outline" size="sm" asChild className="rounded-lg cursor-pointer">
                <Link href="/billing/services" className="cursor-pointer">
                  Manage Services
                </Link>
              </Button>
            </CardHeader>
            {detail.services.length === 0 ? (
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No services configured for this client yet.
              </CardContent>
            ) : (
              <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {detail.services.map((svc) => (
                  <Card key={svc.id} className="bg-card/65 border-primary/12">
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{svc.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">
                            {svc.serviceType.replace(/_/g, " ")} ·{" "}
                            {svc.billingType.replace(/_/g, " ")}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] shrink-0", statusBadgeClass(svc.status))}
                        >
                          {svc.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-border/40">
                        <span className="text-muted-foreground">
                          {svc.nextBillingDate
                            ? `Next: ${formatDate(svc.nextBillingDate)}`
                            : svc.billingCycle || "One-time"}
                        </span>
                        <span className="font-mono font-bold text-foreground">
                          {formatCurrency(svc.amount, svc.currency)}
                        </span>
                      </div>
                      {svc.licenseStatus && (
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", statusBadgeClass(svc.licenseStatus))}
                        >
                          License: {svc.licenseStatus}
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </CardContent>
            )}
          </Card>
        </TabsContent>

        {/* Projects Tab */}
        <TabsContent value="projects" className="outline-none">
          <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Client Projects</CardTitle>
              <Button variant="outline" size="sm" asChild className="rounded-lg cursor-pointer">
                <Link href="/projects" className="cursor-pointer">
                  All Projects
                </Link>
              </Button>
            </CardHeader>
            {detail.projects.length === 0 ? (
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No projects linked to this client yet.
              </CardContent>
            ) : (
              <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {detail.projects.map((p) => (
                  <Card key={p.id} className="bg-card/65 border-primary/12">
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{p.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">
                            {p.category.replace(/_/g, " ")}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] shrink-0", statusBadgeClass(p.status))}
                        >
                          {p.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-border/40 text-muted-foreground">
                        <span>{p.deadline ? `Due ${formatDate(p.deadline)}` : "No deadline"}</span>
                        <span className="font-mono font-semibold text-foreground">
                          {p.budget !== null ? formatCurrency(p.budget, p.currency) : "—"}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </CardContent>
            )}
          </Card>
        </TabsContent>

        {/* Domains, Agreements & Reminders Tab — Dynamic & Clickable */}
        <TabsContent value="assets" className="outline-none space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Domains Card */}
            <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm flex flex-col">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Globe className="h-4 w-4 text-primary" /> Domains ({detail.domains.length})
                </CardTitle>
                <Link
                  href={`/domains?clientId=${encodeURIComponent(detail.id)}`}
                  className="text-[11px] font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  Open Tracker →
                </Link>
              </CardHeader>
              <CardContent className="space-y-2 flex-1">
                {detail.domains.length === 0 ? (
                  <Link
                    href={`/domains?clientId=${encodeURIComponent(detail.id)}`}
                    className="block rounded-xl border border-dashed border-primary/25 bg-primary/[0.03] hover:bg-primary/[0.07] p-4 text-center text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    No domains linked yet. Click to track a domain →
                  </Link>
                ) : (
                  detail.domains.map((d) => {
                    const daysLeft = Math.ceil(
                      (Date.parse(`${d.renewalDate.slice(0, 10)}T00:00:00.000Z`) -
                        todayUtcMs) /
                        86400000
                    );
                    const isExp = daysLeft < 0;
                    const isWarn = daysLeft >= 0 && daysLeft <= 30;
                    return (
                      <Link
                        key={d.id}
                        href={`/domains?domain=${encodeURIComponent(d.domainName)}`}
                        className="block rounded-xl border border-border/50 bg-muted/20 hover:border-primary/40 hover:bg-primary/[0.04] p-3 text-xs space-y-1 transition-all cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold truncate">{d.domainName}</p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] shrink-0",
                              isExp
                                ? "bg-rose-500/10 text-rose-600 border-rose-500/25"
                                : isWarn
                                  ? "bg-amber-500/10 text-amber-600 border-amber-500/25"
                                  : "bg-emerald-500/10 text-emerald-600 border-emerald-500/25"
                            )}
                          >
                            {isExp ? "Expired" : `${daysLeft}d left`}
                          </Badge>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>
                            {formatDate(d.renewalDate)}
                            {d.registrar ? ` · ${d.registrar}` : ""}
                          </span>
                          <span className="font-mono text-foreground">
                            {d.price !== null ? formatCurrency(d.price, d.currency) : "—"}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Agreements Card */}
            <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm flex flex-col">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-primary" /> Agreements (
                  {detail.agreements.length})
                </CardTitle>
                <Link
                  href={`/crm/agreements?clientId=${encodeURIComponent(detail.id)}`}
                  className="text-[11px] font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  Manage →
                </Link>
              </CardHeader>
              <CardContent className="space-y-2 flex-1">
                {detail.agreements.length === 0 ? (
                  <Link
                    href={`/crm/agreements?clientId=${encodeURIComponent(detail.id)}`}
                    className="block rounded-xl border border-dashed border-primary/25 bg-primary/[0.03] hover:bg-primary/[0.07] p-4 text-center text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    No agreements linked yet. Click to manage agreements →
                  </Link>
                ) : (
                  detail.agreements.map((a) => (
                    <Link
                      key={a.id}
                      href={`/crm/agreements?clientId=${encodeURIComponent(detail.id)}`}
                      className="block rounded-xl border border-border/50 bg-muted/20 hover:border-primary/40 hover:bg-primary/[0.04] p-3 text-xs space-y-1 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold truncate">{a.title}</p>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] shrink-0", statusBadgeClass(a.status))}
                        >
                          {a.status}
                        </Badge>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>{formatDate(a.startDate)}</span>
                        <span className="font-mono text-foreground">
                          {formatCurrency(a.setupFee, detail.currency)}
                          {a.maintenanceFee > 0
                            ? ` + ${formatCurrency(a.maintenanceFee, detail.currency)}/mo`
                            : ""}
                        </span>
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Reminders & Renewals Card */}
            <Card className="bg-card/75 border-primary/12 cnit-glow-surface shadow-sm flex flex-col">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Bell className="h-4 w-4 text-primary" /> Reminders &amp; Renewals (
                  {detail.reminders.length})
                </CardTitle>
                <Link
                  href={`/reminders?clientId=${encodeURIComponent(detail.id)}`}
                  className="text-[11px] font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  Open All →
                </Link>
              </CardHeader>
              <CardContent className="space-y-2 flex-1">
                {detail.reminders.length === 0 ? (
                  <Link
                    href={`/reminders?clientId=${encodeURIComponent(detail.id)}`}
                    className="block rounded-xl border border-dashed border-primary/25 bg-primary/[0.03] hover:bg-primary/[0.07] p-4 text-center text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    No reminders linked yet. Click to open Reminders &amp; Renewals →
                  </Link>
                ) : (
                  detail.reminders.map((r) => {
                    const daysLeft = Math.ceil(
                      (Date.parse(`${r.dueDate.slice(0, 10)}T00:00:00.000Z`) - todayUtcMs) /
                        86400000
                    );
                    const isOver = daysLeft < 0;
                    const isSoon = daysLeft >= 0 && daysLeft <= 7;
                    return (
                      <Link
                        key={r.id}
                        href={`/reminders?search=${encodeURIComponent(r.name)}`}
                        className="block rounded-xl border border-border/50 bg-muted/20 hover:border-primary/40 hover:bg-primary/[0.04] p-3 text-xs space-y-1 transition-all cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold truncate">{r.name}</p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] shrink-0",
                              isOver
                                ? "bg-rose-500/10 text-rose-600 border-rose-500/25"
                                : isSoon
                                  ? "bg-amber-500/10 text-amber-600 border-amber-500/25"
                                  : "bg-emerald-500/10 text-emerald-600 border-emerald-500/25"
                            )}
                          >
                            {isOver ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
                          </Badge>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>
                            {formatDate(r.dueDate)} · {r.billingCycle}
                          </span>
                          <span className="font-mono text-foreground">
                            {formatCurrency(r.cost, r.currency)}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <ClientFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        editingClient={detail}
        existingCategories={existingCategories}
        onSaved={() => void refresh()}
      />

      <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {detail.companyName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived clients remain preserved with full billing, invoice, and payment history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleArchive}
              disabled={mutating}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {mutating ? "Archiving..." : "Confirm Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
