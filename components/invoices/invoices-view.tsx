"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  getInvoiceDetail,
  listInvoices,
  type SerializedInvoiceListItem,
} from "@/app/actions/invoices";
import {
  listPendingPayments,
  type SerializedPendingPayment,
} from "@/app/actions/payments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format";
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

export function InvoicesView({
  initialInvoices,
  initialPendingPayments,
  clients,
  services,
}: {
  initialInvoices: SerializedInvoiceListItem[];
  initialPendingPayments: SerializedPendingPayment[];
  clients: InvoiceClientOption[];
  services: InvoiceServiceOption[];
}) {
  const router = useRouter();
  const [invoices, setInvoices] = useState<SerializedInvoiceListItem[]>(initialInvoices);
  const [pendingPayments, setPendingPayments] =
    useState<SerializedPendingPayment[]>(initialPendingPayments);
  const [tab, setTab] = useState<InvoiceTab>("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<RecordPaymentTarget | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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
    const byCurrency = nonVoid.reduce<
      Record<string, { billed: number; collected: number; outstanding: number; overdue: number }>
    >((acc, inv) => {
      if (!acc[inv.currency]) {
        acc[inv.currency] = { billed: 0, collected: 0, outstanding: 0, overdue: 0 };
      }
      acc[inv.currency].billed += inv.totalAmount;
      acc[inv.currency].collected += inv.paidAmount;
      acc[inv.currency].outstanding += inv.dueAmount;
      if (inv.status === "OVERDUE") acc[inv.currency].overdue += inv.dueAmount;
      return acc;
    }, {});

    const bdt = byCurrency["BDT"] ?? { billed: 0, collected: 0, outstanding: 0, overdue: 0 };
    const usd = byCurrency["USD"] ?? { billed: 0, collected: 0, outstanding: 0, overdue: 0 };
    const overdueCount = nonVoid.filter((i) => i.status === "OVERDUE").length;

    return {
      bdt,
      usd,
      overdueCount,
      pendingCount: pendingPayments.length,
    };
  }, [invoices, pendingPayments]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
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
  }, [invoices, tab, search]);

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Invoices</h1>
          <p className="text-muted-foreground mt-1">
            Multi-currency billing, payment collection, and client proof verification.
          </p>
        </div>
        <Button className="cursor-pointer" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          New invoice
        </Button>
      </div>

      {/* v1 Multi-Currency KPI Summary Cards + Pending Proofs Queue */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Collected (BDT)
            </p>
            <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
              {formatCurrency(kpis.bdt.collected, "BDT")}
            </p>
            {kpis.usd.collected > 0 && (
              <p className="text-[11px] font-mono text-muted-foreground mt-1">
                + {formatCurrency(kpis.usd.collected, "USD")}
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Outstanding (BDT)
            </p>
            <p className="text-2xl font-bold font-mono mt-1">
              {formatCurrency(kpis.bdt.outstanding, "BDT")}
            </p>
            {kpis.bdt.overdue > 0 && (
              <p className="text-xs text-destructive mt-1 font-mono">
                {formatCurrency(kpis.bdt.overdue, "BDT")} overdue
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Total Billed (BDT)
            </p>
            <p className="text-2xl font-bold font-mono mt-1">
              {formatCurrency(kpis.bdt.billed, "BDT")}
            </p>
            {kpis.usd.billed > 0 && (
              <p className="text-[11px] font-mono text-muted-foreground mt-1">
                USD: {formatCurrency(kpis.usd.billed, "USD")}
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Overdue</p>
              <p className="text-2xl font-bold mt-1">{kpis.overdueCount}</p>
            </div>
            <AlertTriangle
              className={cn(
                "h-5 w-5",
                kpis.overdueCount > 0 ? "text-rose-500" : "text-muted-foreground/50"
              )}
            />
          </CardContent>
        </Card>
        <Card
          onClick={() => setTab("pending_proofs")}
          className={cn(
            "cursor-pointer transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 bg-card/45 border-border/50 shadow-sm",
            kpis.pendingCount > 0 && "border-amber-500/40 bg-amber-500/[0.06]"
          )}
        >
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Pending Proofs
              </p>
              <p
                className={cn(
                  "text-2xl font-bold mt-1",
                  kpis.pendingCount > 0 ? "text-amber-600 dark:text-amber-400" : ""
                )}
              >
                {kpis.pendingCount}
              </p>
            </div>
            <ShieldAlert
              className={cn(
                "h-5 w-5",
                kpis.pendingCount > 0 ? "text-amber-500" : "text-emerald-500"
              )}
            />
          </CardContent>
        </Card>
      </div>

      {/* Responsive Tabs + Search */}
      <div className="space-y-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as InvoiceTab)}>
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[920px] p-1 h-auto bg-muted/50 rounded-xl whitespace-nowrap md:grid-cols-6">
              <TabsTrigger
                value="all"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Receipt className="h-4 w-4" /> All
              </TabsTrigger>
              <TabsTrigger
                value="pending_proofs"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>Pending Proofs</span>
                {kpis.pendingCount > 0 && (
                  <Badge className="ml-0.5 h-5 px-1.5 text-[10px] bg-amber-500 text-white">
                    {kpis.pendingCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="unpaid"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Clock className="h-4 w-4" /> Unpaid
              </TabsTrigger>
              <TabsTrigger
                value="overdue"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <AlertTriangle className="h-4 w-4" /> Overdue
              </TabsTrigger>
              <TabsTrigger
                value="paid"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Paid
              </TabsTrigger>
              <TabsTrigger
                value="draft_void"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Archive className="h-4 w-4" /> Draft &amp; Void
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        {tab !== "pending_proofs" && (
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, client, service..."
              className="pl-9"
            />
          </div>
        )}
      </div>

      {/* Main Content */}
      {tab === "pending_proofs" ? (
        <PendingPaymentsPanel
          payments={pendingPayments}
          onResolved={() => void refreshAll()}
        />
      ) : filteredInvoices.length === 0 ? (
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="py-12 text-center space-y-2">
            <FileText className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">No invoices match this filter</p>
            <p className="text-xs text-muted-foreground">
              Create a manual invoice or generate one from Services &amp; Billing.
            </p>
          </CardContent>
        </Card>
      ) : (
        <InvoicesList
          invoices={filteredInvoices}
          downloadingId={downloadingId}
          onView={(id) => setDetailInvoiceId(id)}
          onRecordPayment={(target) => setPaymentTarget(target)}
          onDownloadInvoicePdf={(id) => void handleQuickPdf(id, "invoice")}
          onDownloadReceiptPdf={(id) => void handleQuickPdf(id, "receipt")}
        />
      )}

      <InvoiceFormSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        clients={clients}
        services={services}
        onCreated={() => void refreshAll()}
      />

      <InvoiceDetailSheet
        invoiceId={detailInvoiceId}
        open={Boolean(detailInvoiceId)}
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
