"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  Layers,
  ListChecks,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  generateServiceInvoiceNow,
  listClientServices,
  type SerializedClientService,
} from "@/app/actions/billing-services";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { formatCurrency } from "@/lib/format";
import { ServiceFormSheet, type ClientOption } from "./service-form-sheet";
import { InstallmentsDrawer } from "./installments-drawer";
import { ServicesList } from "./services-list";

type BillingFilterTab = "all" | "RECURRING" | "INSTALLMENT" | "ONE_TIME";

function normalizeMonthlyValue(svc: SerializedClientService): number {
  if (
    svc.status !== "ACTIVE" ||
    svc.billingType !== "RECURRING" ||
    svc.currency.toUpperCase() !== "BDT"
  ) {
    return 0;
  }
  switch (svc.billingCycle) {
    case "QUARTERLY":
      return svc.amount / 3;
    case "HALF_YEARLY":
      return svc.amount / 6;
    case "YEARLY":
      return svc.amount / 12;
    case "MONTHLY":
    default:
      return svc.amount;
  }
}

export function ServicesView({
  initialServices,
  clients,
  initialServiceFilter = null,
}: {
  initialServices: SerializedClientService[];
  clients: ClientOption[];
  initialServiceFilter?: string | null;
}) {
  const router = useRouter();
  const [services, setServices] = useState<SerializedClientService[]>(initialServices);
  const [tab, setTab] = useState<BillingFilterTab>("all");
  const [search, setSearch] = useState("");
  const [serviceFilterId, setServiceFilterId] = useState<string | null>(initialServiceFilter);
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingService, setEditingService] = useState<SerializedClientService | null>(null);
  const [installmentsServiceId, setInstallmentsServiceId] = useState<string | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<SerializedClientService | null>(null);
  const [generating, setGenerating] = useState(false);

  const refreshServices = async () => {
    const res = await listClientServices();
    if (res.ok) {
      setServices(res.data);
    } else {
      toast.error(res.error);
    }
    router.refresh();
  };

  const existingServiceTypes = useMemo(() => services.map((s) => s.serviceType), [services]);

  const activeServiceFilter = useMemo(
    () => (serviceFilterId ? services.find((s) => s.id === serviceFilterId) ?? null : null),
    [serviceFilterId, services]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (serviceFilterId && s.id !== serviceFilterId) return false;
      if (tab !== "all" && s.billingType !== tab) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.clientName.toLowerCase().includes(q) ||
        s.serviceType.toLowerCase().includes(q)
      );
    });
  }, [services, tab, search, serviceFilterId]);

  const kpis = useMemo(() => {
    const activeCount = services.filter((s) => s.status === "ACTIVE").length;
    const mrrBdt = services.reduce((sum, s) => sum + normalizeMonthlyValue(s), 0);
    const pendingInstallments = services.reduce(
      (sum, s) => sum + s.installments.filter((i) => i.status === "PENDING").length,
      0
    );
    const autoSuspendCount = services.filter(
      (s) => s.status === "ACTIVE" && s.autoSuspendEnabled
    ).length;
    return { activeCount, mrrBdt, pendingInstallments, autoSuspendCount };
  }, [services]);

  const activeInstallmentsService = useMemo(
    () => services.find((s) => s.id === installmentsServiceId) ?? null,
    [services, installmentsServiceId]
  );

  const handleConfirmGenerateInvoice = async () => {
    if (!invoiceTarget) return;
    setGenerating(true);
    try {
      const res = await generateServiceInvoiceNow(invoiceTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.data.created
          ? `Invoice ${res.data.invoice.invoiceNumber} created.`
          : `Invoice ${res.data.invoice.invoiceNumber} already exists for this cycle.`
      );
      setInvoiceTarget(null);
      await refreshServices();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<CreditCard className="h-5 w-5" />}
        title="Services & Billing Plans"
        description="Manage recurring subscriptions, project installments, and kill-switch policies."
        actions={
          <Button
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => {
              setEditingService(null);
              setSheetOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New Service
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active Services
              </p>
              <p className="text-2xl font-bold">{kpis.activeCount}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Monthly Recurring (MRR)
              </p>
              <p className="text-2xl font-bold font-mono text-emerald-500">
                {formatCurrency(kpis.mrrBdt, "BDT")}
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center">
              <Repeat className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Pending Installments
              </p>
              <p className="text-2xl font-bold text-amber-500">{kpis.pendingInstallments}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center">
              <ListChecks className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Auto-Suspend Guarded
              </p>
              <p className="text-2xl font-bold">{kpis.autoSuspendCount}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-sky-500/10 text-sky-500 border border-sky-500/20 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as BillingFilterTab)}
          className="w-full md:w-auto"
        >
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[580px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap md:grid-cols-4">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Layers className="h-4 w-4" /> All
              </TabsTrigger>
              <TabsTrigger
                value="RECURRING"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Repeat className="h-4 w-4" /> Recurring
              </TabsTrigger>
              <TabsTrigger
                value="INSTALLMENT"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <ListChecks className="h-4 w-4" /> Installments
              </TabsTrigger>
              <TabsTrigger
                value="ONE_TIME"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Zap className="h-4 w-4" /> One-Time
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="flex items-center gap-2">
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service or client..."
              className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
            />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
          </div>
        </div>
      </div>

      {serviceFilterId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Showing service:</span>
            <span className="font-semibold text-primary">
              {activeServiceFilter?.name ?? "Selected Service"}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs cursor-pointer"
            onClick={() => {
              setServiceFilterId(null);
              router.replace("/billing/services");
            }}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Show All Services
          </Button>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-12 text-center space-y-2">
            <CreditCard className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">No billing services found</p>
            <p className="text-xs text-muted-foreground">
              Create a recurring subscription or installment plan to automate invoicing.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ServicesList
          services={filtered}
          viewMode={viewMode}
          onEdit={(svc) => {
            setEditingService(svc);
            setSheetOpen(true);
          }}
          onManageInstallments={(svc) => setInstallmentsServiceId(svc.id)}
          onGenerateInvoice={(svc) => setInvoiceTarget(svc)}
        />
      )}

      <ServiceFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        clients={clients}
        existingServiceTypes={existingServiceTypes}
        editingService={editingService}
        onSaved={() => void refreshServices()}
      />

      <InstallmentsDrawer
        service={activeInstallmentsService}
        open={Boolean(activeInstallmentsService)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInstallmentsServiceId(null);
        }}
        onUpdated={() => void refreshServices()}
      />

      <AlertDialog
        open={Boolean(invoiceTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInvoiceTarget(null);
        }}
      >
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Generate invoice now?</AlertDialogTitle>
            <AlertDialogDescription>
              This will idempotently issue a SENT invoice for{" "}
              <strong>{invoiceTarget?.name}</strong> (
              {invoiceTarget
                ? formatCurrency(invoiceTarget.amount, invoiceTarget.currency)
                : ""}
              ) and advance the next billing cycle if recurring.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={generating}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmGenerateInvoice} disabled={generating}>
              {generating ? "Generating..." : "Generate Invoice"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
