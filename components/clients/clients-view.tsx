"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Building2,
  CheckCircle2,
  CreditCard,
  LayoutGrid,
  List,
  PauseCircle,
  Plus,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveClient,
  listClients,
  type SerializedClientSummary,
} from "@/app/actions/clients";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { SearchClearButton } from "@/components/ui/search-clear-button";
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
import { avatarColor, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ClientFormSheet } from "./client-form-sheet";
import { ClientDetailDialog } from "./client-detail-dialog";
import { ClientList } from "./client-list";

type StatusTab = "all" | "active" | "inactive" | "archived";

export function ClientsView({
  initialClients,
}: {
  initialClients: SerializedClientSummary[];
}) {
  const router = useRouter();
  const [clients, setClients] = useState<SerializedClientSummary[]>(initialClients);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [viewMode, setViewMode] = useState<"table" | "card">("card");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<SerializedClientSummary | null>(null);
  const [detailClientId, setDetailClientId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SerializedClientSummary | null>(null);
  const [archiving, setArchiving] = useState(false);

  const refreshClients = async () => {
    const res = await listClients();
    if (res.ok) {
      setClients(res.data);
    } else {
      toast.error(res.error);
    }
    router.refresh();
  };

  const existingCategories = useMemo(
    () => clients.map((c) => c.category).filter((c): c is string => Boolean(c)),
    [clients]
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusTab !== "all" && c.status !== statusTab) return false;
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q) ||
        (c.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusTab]);

  const kpis = useMemo(() => {
    const activeCount = clients.filter((c) => c.status === "active").length;
    const totalServices = clients.reduce((sum, c) => sum + c.activeServicesCount, 0);
    const totalDueBdt = clients
      .filter((c) => c.currency === "BDT")
      .reduce((sum, c) => sum + c.totalDue, 0);
    const totalLtvBdt = clients
      .filter((c) => c.currency === "BDT")
      .reduce((sum, c) => sum + c.totalInvoiced, 0);
    const totalLtvUsd = clients
      .filter((c) => c.currency === "USD")
      .reduce((sum, c) => sum + c.totalInvoiced, 0);
    return {
      total: clients.length,
      activeCount,
      totalServices,
      totalDueBdt,
      totalLtvBdt,
      totalLtvUsd,
    };
  }, [clients]);

  const highlightClients = useMemo(() => {
    const active = clients.filter((c) => c.status === "active");
    const sorted = [...active].sort(
      (a, b) => b.totalInvoiced - a.totalInvoiced || b.activeServicesCount - a.activeServicesCount
    );
    return sorted.slice(0, 4);
  }, [clients]);

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const res = await archiveClient(archiveTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${archiveTarget.companyName} archived.`);
      setArchiveTarget(null);
      await refreshClients();
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Users className="h-5 w-5" />}
        title="Clients"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {kpis.activeCount} Active
          </Badge>
        }
        description={`${kpis.activeCount} active accounts · ${formatCurrency(kpis.totalLtvBdt, "BDT")}${kpis.totalLtvUsd > 0 ? ` + ${formatCurrency(kpis.totalLtvUsd, "USD")}` : ""} lifetime value`}
        actions={
          <Button
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => {
              setEditingClient(null);
              setSheetOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New client
          </Button>
        }
      />

      {/* v1 Active Clients Gradient Highlights Strip */}
      {highlightClients.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold tracking-tight text-foreground">Active Clients</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {highlightClients.map((c) => (
              <Card
                key={c.id}
                onClick={() => setDetailClientId(c.id)}
                className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-gradient-to-br from-primary/10 via-primary/5 to-card border border-primary/25 dark:from-primary/15 dark:via-primary/5 dark:to-card cursor-pointer relative shadow-sm"
              >
                <CardHeader className="pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className={cn("text-white", avatarColor(c.companyName))}>
                        <Building2 className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <CardTitle className="text-sm font-semibold truncate group-hover:text-primary transition-colors">
                        {c.companyName}
                      </CardTitle>
                      <CardDescription className="text-[10px] truncate">
                        {c.name || "—"}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pb-3.5 text-[11px] text-muted-foreground">
                  <div className="flex items-center justify-between pt-1">
                    <span>Lifetime Value</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[9px] py-0 px-1.5 h-4.5 shrink-0">
                        {c.currency}
                      </Badge>
                      <span className="font-bold text-foreground font-mono">
                        {formatCurrency(c.totalInvoiced, c.currency)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Clients</p>
              <p className="text-2xl font-bold mt-1">{kpis.total}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Active</p>
              <p className="text-2xl font-bold mt-1">{kpis.activeCount}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">
                Active Services
              </p>
              <p className="text-2xl font-bold mt-1">{kpis.totalServices}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">
                Outstanding Due
              </p>
              <p className="text-2xl font-bold mt-1 font-mono">
                {formatCurrency(kpis.totalDueBdt, "BDT")}
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Tabs
          value={statusTab}
          onValueChange={(v) => setStatusTab(v as StatusTab)}
          className="w-full md:w-auto"
        >
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[540px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap md:grid-cols-4">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Building2 className="h-4 w-4" /> All
              </TabsTrigger>
              <TabsTrigger
                value="active"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Active
              </TabsTrigger>
              <TabsTrigger
                value="inactive"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <PauseCircle className="h-4 w-4" /> Inactive
              </TabsTrigger>
              <TabsTrigger
                value="archived"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Archive className="h-4 w-4" /> Archived
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, contact, phone..."
              className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
            />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
          </div>
          <div className="hidden md:flex items-center h-10 gap-1 bg-background/70 p-1 rounded-xl border border-border/60 shrink-0">
            <Button
              type="button"
              variant={viewMode === "card" ? "secondary" : "ghost"}
              size="sm"
              className="h-full px-3 rounded-lg cursor-pointer text-xs flex items-center gap-1.5"
              onClick={() => setViewMode("card")}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Card View
            </Button>
            <Button
              type="button"
              variant={viewMode === "table" ? "secondary" : "ghost"}
              size="sm"
              className="h-full px-3 rounded-lg cursor-pointer text-xs flex items-center gap-1.5"
              onClick={() => setViewMode("table")}
            >
              <List className="h-3.5 w-3.5" /> List View
            </Button>
          </div>
        </div>
      </div>

      {filteredClients.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-12 text-center space-y-2">
            <Building2 className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">No matching clients found</p>
            <p className="text-xs text-muted-foreground">
              Adjust your filters or add a new client account to get started.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ClientList
          clients={filteredClients}
          viewMode={viewMode}
          onView={(id) => setDetailClientId(id)}
          onEdit={(client) => {
            setEditingClient(client);
            setSheetOpen(true);
          }}
          onArchive={(client) => setArchiveTarget(client)}
        />
      )}

      <ClientFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingClient={editingClient}
        existingCategories={existingCategories}
        onSaved={() => void refreshClients()}
      />

      <ClientDetailDialog
        clientId={detailClientId}
        open={Boolean(detailClientId)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDetailClientId(null);
        }}
        onEdit={(client) => {
          setEditingClient(client);
          setSheetOpen(true);
        }}
        onArchived={() => void refreshClients()}
      />

      <AlertDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setArchiveTarget(null);
        }}
      >
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {archiveTarget?.companyName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived clients remain preserved with full billing and invoice history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmArchive}
              disabled={archiving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {archiving ? "Archiving..." : "Archive Client"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
