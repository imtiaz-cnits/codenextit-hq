"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  getInvoiceDetail,
  listInvoices,
  type InvoiceLineItemSuggestion,
  type SerializedInvoiceDetail,
  type SerializedInvoiceListItem,
} from "@/app/actions/invoices";
import {
  listPendingPayments,
  type SerializedPendingPayment,
} from "@/app/actions/payments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
import type { WorkspaceBrandingInfo } from "@/lib/invoice-templates";
import { downloadV2InvoicePdf, downloadV2ReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import {
  InvoiceFormSheet,
  type InvoiceClientOption,
  type InvoiceServiceOption,
} from "./invoice-form-sheet";
import { InvoiceDetailSheet } from "./invoice-detail-sheet";
import {
  RecordPaymentDialog,
  type RecordPaymentTarget,
} from "./record-payment-dialog";
import { PendingPaymentsPanel } from "./pending-payments-panel";
import { InvoicesList } from "./invoices-list";

type InvoiceTab = "all" | "pending_proofs" | "unpaid" | "overdue" | "paid" | "draft_void";

const TAB_HEADINGS: Record<InvoiceTab, string> = {
  all: "All invoices",
  pending_proofs: "Pending payment proofs",
  unpaid: "Unpaid invoices",
  overdue: "Overdue invoices",
  paid: "Paid invoices",
  draft_void: "Draft & void invoices",
};

export function InvoicesView({
  initialInvoices,
  initialPendingPayments,
  clients,
  services,
  lineItemSuggestions = [],
  branding,
  initialServiceFilter = null,
}: {
  initialInvoices: SerializedInvoiceListItem[];
  initialPendingPayments: SerializedPendingPayment[];
  clients: InvoiceClientOption[];
  services: InvoiceServiceOption[];
  lineItemSuggestions?: InvoiceLineItemSuggestion[];
  branding?: WorkspaceBrandingInfo;
  initialServiceFilter?: string | null;
}) {
  const router = useRouter();
  const [invoices, setInvoices] = useState<SerializedInvoiceListItem[]>(initialInvoices);
  const [pendingPayments, setPendingPayments] =
    useState<SerializedPendingPayment[]>(initialPendingPayments);
  const [tab, setTab] = useState<InvoiceTab>("all");
  const [search, setSearch] = useState("");
  const [serviceFilterId, setServiceFilterId] = useState<string | null>(initialServiceFilter);
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<SerializedInvoiceDetail | null>(null);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<RecordPaymentTarget | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const tabsSectionRef = useRef<HTMLDivElement | null>(null);

  const draftCount = useMemo(
    () => invoices.filter((i) => i.status === "DRAFT").length,
    [invoices]
  );

  const handleOpenEdit = async (invoiceId: string) => {
    const res = await getInvoiceDetail(invoiceId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (res.data.status === "PAID" || res.data.status === "VOID") {
      toast.error("Paid or void invoices cannot be edited.");
      return;
    }
    setEditingInvoice(res.data);
    setCreateOpen(true);
  };

  const refreshAll = async () => {
    const [invRes, pendRes] = await Promise.all([listInvoices(), listPendingPayments()]);
    if (invRes.ok) setInvoices(invRes.data);
    else toast.error(invRes.error);
    if (pendRes.ok) setPendingPayments(pendRes.data);
    else toast.error(pendRes.error);
    router.refresh();
  };

  const kpis = useMemo(() => {
    const nonVoid = invoices.filter((i) => i.status !== "VOID");
    const bdtInvoices = nonVoid.filter((i) => i.currency.toUpperCase() === "BDT");
    const bdt = bdtInvoices.reduce(
      (acc, inv) => {
        acc.billed += inv.totalAmount;
        acc.collected += inv.paidAmount;
        acc.outstanding += inv.dueAmount;
        if (inv.status === "OVERDUE") acc.overdue += inv.dueAmount;
        return acc;
      },
      { billed: 0, collected: 0, outstanding: 0, overdue: 0 }
    );
    const overdueCount = nonVoid.filter((i) => i.status === "OVERDUE").length;
    const unpaidCount = nonVoid.filter(
      (i) => i.status === "SENT" || i.status === "PARTIAL"
    ).length;
    const paidCount = nonVoid.filter((i) => i.status === "PAID").length;
    const draftVoidCount = invoices.filter(
      (i) => i.status === "DRAFT" || i.status === "VOID"
    ).length;
    const collectionRate =
      bdt.billed > 0 ? Math.min(100, Math.round((bdt.collected / bdt.billed) * 100)) : 0;

    return {
      bdt,
      overdueCount,
      unpaidCount,
      paidCount,
      draftVoidCount,
      activeCount: nonVoid.length,
      collectionRate,
      pendingCount: pendingPayments.length,
    };
  }, [invoices, pendingPayments]);

  const tabItems: {
    value: InvoiceTab;
    label: string;
    count: number;
    icon: typeof Receipt;
    tone?: "amber" | "rose";
  }[] = [
    { value: "all", label: "All", count: invoices.length, icon: Receipt },
    {
      value: "pending_proofs",
      label: "Pending Proofs",
      count: kpis.pendingCount,
      icon: ShieldAlert,
      tone: kpis.pendingCount > 0 ? "amber" : undefined,
    },
    { value: "unpaid", label: "Unpaid", count: kpis.unpaidCount, icon: Clock },
    {
      value: "overdue",
      label: "Overdue",
      count: kpis.overdueCount,
      icon: AlertTriangle,
      tone: kpis.overdueCount > 0 ? "rose" : undefined,
    },
    { value: "paid", label: "Paid", count: kpis.paidCount, icon: CheckCircle2 },
    { value: "draft_void", label: "Draft & Void", count: kpis.draftVoidCount, icon: Archive },
  ];

  const clientsWithServices = useMemo(
    () => new Set(services.map((s) => s.clientId)),
    [services]
  );

  const activeServiceFilter = useMemo(
    () => (serviceFilterId ? services.find((s) => s.id === serviceFilterId) ?? null : null),
    [serviceFilterId, services]
  );

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (serviceFilterId && inv.serviceId !== serviceFilterId) return false;
      if (tab === "unpaid" && inv.status !== "SENT" && inv.status !== "PARTIAL") return false;
      if (tab === "overdue" && inv.status !== "OVERDUE") return false;
      if (tab === "paid" && inv.status !== "PAID") return false;
      if (tab === "draft_void" && inv.status !== "DRAFT" && inv.status !== "VOID") return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q) ||
        (inv.serviceName ?? "").toLowerCase().includes(q)
      );
    });
  }, [invoices, tab, search, serviceFilterId]);

  const handleQuickPdf = async (invoiceId: string, kind: "invoice" | "receipt") => {
    setDownloadingId(invoiceId);
    try {
      const res = await getInvoiceDetail(invoiceId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (kind === "invoice") {
        await downloadV2InvoicePdf(res.data);
        toast.success(`Downloaded ${res.data.invoiceNumber}.pdf`);
      } else {
        await downloadV2ReceiptPdf(res.data);
        toast.success(`Downloaded RCP-${res.data.invoiceNumber}.pdf`);
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error("Failed to generate PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Modern Hero Banner */}
      <div className="cnit-hero-banner relative overflow-hidden rounded-2xl border border-white/15 p-4 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-fuchsia-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/3 -bottom-20 h-36 w-52 rounded-full bg-sky-400/20 blur-3xl"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/16 border border-white/25 text-white backdrop-blur-md shadow-inner">
              <Receipt className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight leading-tight text-white">
                  Invoices
                </h1>
                <Badge
                  variant="outline"
                  className="rounded-full bg-white/18 text-white border-white/30 text-[11px] font-medium px-2.5 py-0.5"
                >
                  {invoices.length} Total
                </Badge>
              </div>
              <p className="text-sm text-white/85 mt-0.5">
                BDT (৳) billing, payment collection, and client proof verification.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {kpis.bdt.billed > 0 && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/14 backdrop-blur-md px-3 py-2 text-xs text-white">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                <span className="text-white/85">Collected</span>
                <span className="font-mono tabular-nums font-semibold text-white">
                  {kpis.collectionRate}%
                </span>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTab("draft_void");
                tabsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="h-10 px-3.5 rounded-xl border-amber-500/35 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 hover:border-amber-500/55 font-medium cursor-pointer"
            >
              <Archive className="mr-1.5 h-4 w-4" />
              Draft Invoices
              <span className="ml-1 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold font-mono tabular-nums text-white shadow-sm">
                {draftCount}
              </span>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-10 px-3.5 rounded-xl border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary font-medium cursor-pointer"
            >
              <Link href="/finance/invoices/studio">
                <Printer className="mr-1.5 h-4 w-4" />
                A4 Studio
              </Link>
            </Button>
            <Button
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
              onClick={() => {
                setEditingInvoice(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New invoice
            </Button>
          </div>
        </div>
      </div>

      {/* Modern Bento KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <Card className="group relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card/70 to-card/55 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5">
          <CardContent className="p-4 flex h-full flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Collected (BDT)
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400 mt-1">
                  {formatCurrency(kpis.bdt.collected, "BDT")}
                </p>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 transition-transform duration-300 group-hover:scale-105">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Collection rate</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {kpis.collectionRate}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-emerald-500/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${kpis.collectionRate}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.07] via-card/70 to-card/55 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5">
          <CardContent className="p-4 flex h-full flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Outstanding (BDT)
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums tracking-tight mt-1">
                  {formatCurrency(kpis.bdt.outstanding, "BDT")}
                </p>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary transition-transform duration-300 group-hover:scale-105">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="text-[11px]">
              {kpis.bdt.overdue > 0 ? (
                <span className="inline-flex items-center rounded-full bg-rose-500/12 border border-rose-500/20 px-2 py-0.5 font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                  {formatCurrency(kpis.bdt.overdue, "BDT")} overdue
                </span>
              ) : (
                <span className="text-muted-foreground">
                  {kpis.unpaidCount > 0
                    ? `${kpis.unpaidCount} awaiting payment`
                    : "No overdue balance"}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/60 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 hover:border-primary/25">
          <CardContent className="p-4 flex h-full flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Billed (BDT)
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums tracking-tight mt-1">
                  {formatCurrency(kpis.bdt.billed, "BDT")}
                </p>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground/80 transition-transform duration-300 group-hover:scale-105 group-hover:bg-primary/12 group-hover:text-primary">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {kpis.activeCount} active invoice{kpis.activeCount === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "group relative overflow-hidden rounded-2xl border shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5",
            kpis.overdueCount > 0
              ? "border-rose-500/30 bg-gradient-to-br from-rose-500/[0.07] via-card/70 to-card/55"
              : "border-border/60 bg-card/60 hover:border-border"
          )}
        >
          <CardContent className="p-4 flex h-full flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Overdue
                </p>
                <p
                  className={cn(
                    "text-2xl font-bold font-mono tabular-nums tracking-tight mt-1",
                    kpis.overdueCount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                  )}
                >
                  {kpis.overdueCount}
                </p>
              </div>
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105",
                  kpis.overdueCount > 0
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                    : "bg-muted text-muted-foreground/70"
                )}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {kpis.overdueCount > 0 ? "Follow-up required" : "All invoices on schedule"}
            </p>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          onClick={() => setTab("pending_proofs")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setTab("pending_proofs");
            }
          }}
          className={cn(
            "group relative overflow-hidden rounded-2xl border shadow-sm cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            kpis.pendingCount > 0
              ? "border-amber-500/40 bg-gradient-to-br from-amber-500/[0.09] via-card/70 to-card/55"
              : "border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.05] via-card/70 to-card/55"
          )}
        >
          <CardContent className="p-4 flex h-full flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Pending Proofs
                </p>
                <p
                  className={cn(
                    "text-2xl font-bold font-mono tabular-nums tracking-tight mt-1",
                    kpis.pendingCount > 0 ? "text-amber-600 dark:text-amber-400" : ""
                  )}
                >
                  {kpis.pendingCount}
                </p>
              </div>
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105",
                  kpis.pendingCount > 0
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                )}
              >
                <ShieldAlert className="h-4 w-4" />
              </div>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">
              <span>{kpis.pendingCount > 0 ? "Review queue" : "All verified"}</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Unified Modern Pill Tab Bar + Search Toolbar */}
      <div
        ref={tabsSectionRef}
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 scroll-mt-20"
      >
        <Tabs value={tab} onValueChange={(v) => setTab(v as InvoiceTab)} className="min-w-0">
          <div className="overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:pb-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto h-auto p-1 bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
              {tabItems.map((item) => {
                const Icon = item.icon;
                const isActive = tab === item.value;
                return (
                  <TabsTrigger
                    key={item.value}
                    value={item.value}
                    className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                    <span
                      className={cn(
                        "inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono tabular-nums font-semibold transition-colors",
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : item.tone === "amber"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : item.tone === "rose"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              : "bg-muted text-muted-foreground"
                      )}
                    >
                      {item.count}
                    </span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
        </Tabs>

        {tab !== "pending_proofs" && (
          <div className="flex items-center gap-2 w-full sm:max-w-md xl:w-auto shrink-0">
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
            <div className="relative flex-1 xl:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, client, service..."
                className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Active Service Filter Pill */}
      {serviceFilterId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Filtered by Billing Service:</span>
            <Link
              href={`/billing/services?serviceId=${serviceFilterId}`}
              className="font-semibold text-primary hover:underline"
            >
              {activeServiceFilter?.name ?? "Selected Service"}
            </Link>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs cursor-pointer"
            onClick={() => {
              setServiceFilterId(null);
              router.replace("/finance/invoices");
            }}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Clear Filter
          </Button>
        </div>
      )}

      {/* Main Content */}
      {tab === "pending_proofs" ? (
        <PendingPaymentsPanel
          payments={pendingPayments}
          onResolved={() => void refreshAll()}
        />
      ) : filteredInvoices.length === 0 ? (
        <Card className="rounded-2xl bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-14 text-center space-y-2.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <FileText className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold">No invoices match this filter</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Create a manual invoice or generate one from Services &amp; Billing.
            </p>
          </CardContent>
        </Card>
      ) : (
        <InvoicesList
          invoices={filteredInvoices}
          clientsWithServices={clientsWithServices}
          viewMode={viewMode}
          heading={TAB_HEADINGS[tab]}
          downloadingId={downloadingId}
          onView={(id) => setDetailInvoiceId(id)}
          onEdit={(id) => void handleOpenEdit(id)}
          onRecordPayment={(target) => setPaymentTarget(target)}
          onDownloadInvoicePdf={(id) => void handleQuickPdf(id, "invoice")}
          onDownloadReceiptPdf={(id) => void handleQuickPdf(id, "receipt")}
        />
      )}

      <InvoiceFormSheet
        open={createOpen}
        onOpenChange={(nextOpen) => {
          setCreateOpen(nextOpen);
          if (!nextOpen) setEditingInvoice(null);
        }}
        clients={clients}
        services={services}
        lineItemSuggestions={lineItemSuggestions}
        editingInvoice={editingInvoice}
        draftCount={draftCount}
        onCreated={() => void refreshAll()}
      />

      <InvoiceDetailSheet
        invoiceId={detailInvoiceId}
        open={Boolean(detailInvoiceId)}
        branding={branding}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDetailInvoiceId(null);
        }}
        onRecordPayment={(target) => {
          setDetailInvoiceId(null);
          setPaymentTarget(target);
        }}
        onUpdated={() => void refreshAll()}
      />

      <RecordPaymentDialog
        target={paymentTarget}
        open={Boolean(paymentTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPaymentTarget(null);
        }}
        onRecorded={() => void refreshAll()}
      />
    </div>
  );
}
