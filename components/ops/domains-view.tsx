"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  deleteDomain,
  listDomains,
  renewDomain,
  type DomainUrgency,
  type SerializedDomain,
} from "@/app/actions/domains";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/format";
import { DomainFormSheet } from "./domain-form-sheet";

interface DomainsViewProps {
  initialDomains: SerializedDomain[];
  clients: Array<{ id: string; companyName: string }>;
  projects?: Array<{ id: string; name: string; clientId: string | null }>;
  initialSearch?: string;
  highlightDomain?: string;
}

function addOneYearIso(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return isoDate;
  const next = new Date(Date.UTC(y + 1, m - 1, d));
  return next.toISOString().slice(0, 10);
}

function urgencyBadge(urgency: DomainUrgency, days: number): { label: string; cls: string } {
  if (urgency === "EXPIRED") {
    return {
      label: `Expired (${Math.abs(days)}d ago)`,
      cls: "bg-rose-500/10 text-rose-500 border-rose-500/20",
    };
  }
  if (urgency === "EXPIRING_30") {
    return {
      label: days === 0 ? "Expires Today" : `${days}d left`,
      cls: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    };
  }
  if (urgency === "EXPIRING_60") {
    return {
      label: `${days}d left`,
      cls: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    };
  }
  return {
    label: `${days}d left`,
    cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  };
}

export function DomainsView({
  initialDomains,
  clients,
  projects = [],
  initialSearch = "",
  highlightDomain,
}: DomainsViewProps) {
  const [domains, setDomains] = useState<SerializedDomain[]>(initialDomains);
  const [tab, setTab] = useState<"all" | "expiring" | "expired" | "healthy">("all");
  const [search, setSearch] = useState(initialSearch);
  const [viewMode, setViewMode] = useState<"card" | "list">("card");
  const normalizedHighlight = highlightDomain?.trim().toLowerCase() || "";

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedDomain | null>(null);
  const [renewTarget, setRenewTarget] = useState<SerializedDomain | null>(null);
  const [renewDate, setRenewDate] = useState("");
  const [renewCost, setRenewCost] = useState("");
  const [recordExpense, setRecordExpense] = useState(true);
  const [renewNotes, setRenewNotes] = useState("");
  const [renewing, setRenewing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerializedDomain | null>(null);
  const [deleting, setDeleting] = useState(false);

  const kpis = useMemo(() => {
    let expired = 0;
    let expiring30 = 0;
    let expiring60 = 0;
    let healthy = 0;
    let legacyNonBdtCount = 0;
    let annualBdtTotal = 0;
    for (const d of domains) {
      if (d.urgency === "EXPIRED") expired += 1;
      else if (d.urgency === "EXPIRING_30") expiring30 += 1;
      else if (d.urgency === "EXPIRING_60") expiring60 += 1;
      else healthy += 1;
      if ((d.currency || "BDT").toUpperCase() === "BDT") {
        annualBdtTotal += d.price ?? 0;
      } else {
        legacyNonBdtCount += 1;
      }
    }
    return {
      total: domains.length,
      expired,
      expiring30,
      expiring60,
      healthy,
      legacyNonBdtCount,
      annualBdtTotal,
    };
  }, [domains]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return domains.filter((d) => {
      if (tab === "expired" && d.urgency !== "EXPIRED") return false;
      if (tab === "expiring" && d.urgency !== "EXPIRING_30" && d.urgency !== "EXPIRING_60") {
        return false;
      }
      if (tab === "healthy" && d.urgency !== "HEALTHY") return false;
      if (!q) return true;
      return (
        d.domainName.toLowerCase().includes(q) ||
        (d.clientName ?? "").toLowerCase().includes(q) ||
        (d.registrar ?? "").toLowerCase().includes(q)
      );
    });
  }, [domains, tab, search]);

  async function refreshDomains() {
    const res = await listDomains();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setDomains(res.data);
  }

  function openRenew(domain: SerializedDomain) {
    const isLegacyNonBdt = (domain.currency || "BDT").toUpperCase() !== "BDT";
    setRenewTarget(domain);
    setRenewDate(addOneYearIso(domain.renewalDate));
    setRenewCost(!isLegacyNonBdt && domain.price !== null ? String(domain.price) : "");
    setRecordExpense(true);
    setRenewNotes("");
  }

  async function handleRenewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renewTarget) return;
    setRenewing(true);
    const res = await renewDomain({
      id: renewTarget.id,
      newRenewalDate: renewDate,
      cost: renewCost.trim() === "" ? null : Number(renewCost),
      currency: "BDT",
      recordExpense,
      notes: renewNotes,
    });
    setRenewing(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(
      res.data.expenseLogged
        ? `Renewed until ${formatDate(res.data.renewalDate)} & logged ledger expense.`
        : `Renewed until ${formatDate(res.data.renewalDate)}.`
    );
    setRenewTarget(null);
    await refreshDomains();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteDomain(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Domain deleted.");
    await refreshDomains();
  }

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Globe className="h-5 w-5" />}
        title="Domain Tracker"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {kpis.total} Total
          </Badge>
        }
        description={
          kpis.legacyNonBdtCount > 0
            ? `Monitor client and agency domain expiries in BDT (৳). ${kpis.legacyNonBdtCount} legacy non-BDT record(s) preserved read-only.`
            : "Monitor client and agency domain expiries, registrars, and 1-click annual renewals (BDT ৳)."
        }
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Add Domain
          </Button>
        }
      />

      {/* KPI Cards (v1 glassmorphic icon cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 backdrop-blur-sm border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Domains
              </p>
              <p className="text-3xl font-bold text-foreground">{kpis.total}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20">
              <Globe className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 backdrop-blur-sm border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active &amp; Safe
              </p>
              <p className="text-3xl font-bold text-emerald-500">{kpis.healthy}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 backdrop-blur-sm border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Expiring Soon
              </p>
              <p className="text-3xl font-bold text-amber-500">
                {kpis.expiring30 + kpis.expiring60}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 backdrop-blur-sm border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Expired
              </p>
              <p className="text-3xl font-bold text-rose-500">{kpis.expired}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center border border-rose-500/20">
              <AlertCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs + Search */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl">
          <div className="overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[700px] md:grid-cols-4 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Globe className="h-4 w-4" /> All ({kpis.total})
              </TabsTrigger>
              <TabsTrigger
                value="expiring"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Clock className="h-4 w-4" /> Expiring ({kpis.expiring30 + kpis.expiring60})
              </TabsTrigger>
              <TabsTrigger
                value="expired"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <AlertTriangle className="h-4 w-4" /> Expired ({kpis.expired})
              </TabsTrigger>
              <TabsTrigger
                value="healthy"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Active ({kpis.healthy})
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="hidden md:flex items-center h-10 gap-1 rounded-xl border border-border/60 p-1 bg-background/70 shrink-0">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "card" ? "secondary" : "ghost"}
                onClick={() => setViewMode("card")}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                aria-label="Card grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "list" ? "secondary" : "ghost"}
                onClick={() => setViewMode("list")}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                aria-label="Table list view"
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
            <div className="relative flex-1 lg:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search domain, client, registrar..."
                className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
              />
              {search && <SearchClearButton onClick={() => setSearch("")} />}
            </div>
          </div>
        </div>

        <TabsContent value={tab} className="outline-none space-y-3">
          {filtered.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-14 text-center text-sm text-muted-foreground">
                No domains match the current filter.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card
                className={
                  viewMode === "list"
                    ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
                    : "hidden"
                }
              >
                <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
                  <CardTitle className="text-base">Tracked Domains ({filtered.length})</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-muted/30">
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Domain
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Client
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Registrar
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Renewal Date
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Price
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pager.pageItems.map((d) => {
                      const badge = urgencyBadge(d.urgency, d.daysRemaining);
                      const isPointed =
                        normalizedHighlight.length > 0 &&
                        d.domainName.trim().toLowerCase() === normalizedHighlight;
                      return (
                        <TableRow
                          key={d.id}
                          className={
                            isPointed
                              ? "bg-primary/[0.08] hover:bg-primary/[0.11] ring-1 ring-inset ring-primary/40 transition-colors"
                              : "hover:bg-muted/20 transition-colors"
                          }
                        >
                          <TableCell>
                            <div className="font-semibold text-sm">{d.domainName}</div>
                            {d.autoRenew && (
                              <Badge variant="secondary" className="text-[10px] mt-0.5">
                                Auto-Renew
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            <div>{d.clientName ?? "Internal / Office"}</div>
                            {d.projectName && (
                              <Badge
                                variant="outline"
                                className="text-[10px] mt-0.5 bg-primary/10 text-primary border-primary/20"
                              >
                                {d.projectName}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {d.registrar ?? "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="text-xs font-medium">{formatDate(d.renewalDate)}</div>
                            <Badge variant="outline" className={`text-[10px] mt-0.5 ${badge.cls}`}>
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {d.price !== null ? (
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                {d.currency.toUpperCase() !== "BDT" && (
                                  <Badge variant="outline" className="text-[9px] py-0 px-1 text-amber-600 border-amber-500/30">
                                    Legacy {d.currency}
                                  </Badge>
                                )}
                                <span>{formatCurrency(d.price, d.currency)}</span>
                              </div>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openRenew(d)}
                                className="h-8 text-xs cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5 mr-1" /> Renew
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => {
                                  setEditing(d);
                                  setSheetOpen(true);
                                }}
                                className="h-8 w-8 cursor-pointer"
                                title="Edit Domain"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeleteTarget(d)}
                                className="h-8 w-8 text-destructive cursor-pointer"
                                title="Delete Domain"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              <div
                className={
                  viewMode === "card"
                    ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
                    : "grid grid-cols-1 gap-3 md:hidden"
                }
              >
                {pager.pageItems.map((d) => {
                  const badge = urgencyBadge(d.urgency, d.daysRemaining);
                  const isPointed =
                    normalizedHighlight.length > 0 &&
                    d.domainName.trim().toLowerCase() === normalizedHighlight;
                  return (
                    <Card
                      key={d.id}
                      className={
                        isPointed
                          ? "group bg-primary/[0.05] border-2 border-primary/50 ring-2 ring-primary/20 shadow-md transition-all duration-300 flex flex-col"
                          : "group bg-card/75 border border-primary/12 cnit-glow-surface transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 flex flex-col"
                      }
                    >
                      <CardContent className="p-4 space-y-3 flex-1 flex flex-col">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/15">
                                <Globe className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-sm truncate">{d.domainName}</div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {d.clientName ?? "Internal / Office"}
                                  {d.projectName ? ` · ${d.projectName}` : ""} ·{" "}
                                  {d.registrar ?? "—"}
                                </div>
                              </div>
                            </div>
                          </div>
                          <Badge variant="outline" className={`text-[10px] shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto pt-1">
                          <div className="flex flex-col gap-1">
                            <span>Expires: {formatDate(d.renewalDate)}</span>
                            {d.autoRenew && (
                              <Badge variant="secondary" className="text-[10px] w-fit">
                                Auto-Renew
                              </Badge>
                            )}
                          </div>
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {d.price !== null ? formatCurrency(d.price, d.currency) : "—"}
                          </span>
                        </div>
                        <div className="flex gap-2 pt-2.5 border-t border-border/40">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openRenew(d)}
                            className="flex-1 h-8 text-xs cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Renew
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(d);
                              setSheetOpen(true);
                            }}
                            className="h-8 px-2 cursor-pointer"
                            title="Edit Domain"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(d)}
                            className="h-8 px-2 text-destructive cursor-pointer"
                            title="Delete Domain"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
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
        </TabsContent>
      </Tabs>

      <DomainFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        clients={clients}
        projects={projects}
        onSaved={refreshDomains}
      />

      {/* Quick Renew Dialog */}
      <Dialog open={Boolean(renewTarget)} onOpenChange={(o) => !o && setRenewTarget(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl p-5 space-y-3">
          <DialogHeader>
            <DialogTitle>Renew {renewTarget?.domainName}</DialogTitle>
            <DialogDescription>
              Extend the renewal date, sync linked reminders, and optionally post to Expenses.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenewSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">New Expiry / Renewal Date</Label>
              <FlatDatePicker
                date={renewDate}
                onChange={setRenewDate}
                placeholder="Select new renewal date"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ren-cost" className="text-xs">
                  Renewal Cost (BDT ৳)
                </Label>
                <Input
                  id="ren-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={renewCost}
                  onChange={(e) => setRenewCost(e.target.value)}
                  placeholder="e.g. 1800"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ren-currency" className="text-xs">
                  Ledger Currency
                </Label>
                <Input
                  id="ren-currency"
                  value="BDT (৳)"
                  readOnly
                  disabled
                  placeholder="BDT (৳)"
                />
              </div>
            </div>
            {renewTarget && renewTarget.currency.toUpperCase() !== "BDT" && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                Legacy {renewTarget.currency} domain ({renewTarget.price ?? 0} {renewTarget.currency}) is preserved. Enter a BDT (৳) amount above to log the renewal expense.
              </p>
            )}
            <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/20 p-2.5">
              <span className="text-xs font-medium">Log expense in Transactions Ledger</span>
              <Switch
                checked={recordExpense}
                onCheckedChange={setRecordExpense}
                aria-label="Log domain renewal expense"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ren-notes" className="text-xs">
                Notes (Optional)
              </Label>
              <Textarea
                id="ren-notes"
                rows={2}
                value={renewNotes}
                onChange={(e) => setRenewNotes(e.target.value)}
                placeholder="e.g. Renewed via Namecheap corporate card"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenewTarget(null)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={renewing} className="cursor-pointer">
                {renewing && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Confirm Renewal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.domainName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the domain from renewal tracking and the calendar feed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete Domain
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
