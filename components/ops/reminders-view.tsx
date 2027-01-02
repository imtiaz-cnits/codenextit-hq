"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit,
  FastForward,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  completeAndAdvanceReminder,
  deleteReminder,
  listReminders,
  type SerializedReminder,
} from "@/app/actions/reminders";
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
import { Input } from "@/components/ui/input";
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
import { formatCurrency, formatDate } from "@/lib/format";
import { ReminderFormSheet } from "./reminder-form-sheet";

interface RemindersViewProps {
  initialReminders: SerializedReminder[];
  clients: Array<{ id: string; companyName: string }>;
  domains: Array<{ id: string; domainName: string }>;
  initialSearch?: string;
}

function dueBadge(days: number): { label: string; cls: string } {
  if (days < 0) {
    return {
      label: `${Math.abs(days)}d overdue`,
      cls: "bg-rose-500/15 text-rose-500 border-rose-500/30 animate-pulse",
    };
  }
  if (days === 0) {
    return {
      label: "Due Today",
      cls: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    };
  }
  if (days <= 7) {
    return {
      label: `In ${days}d`,
      cls: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    };
  }
  return {
    label: `In ${days}d`,
    cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  };
}

export function RemindersView({
  initialReminders,
  clients,
  domains,
  initialSearch = "",
}: RemindersViewProps) {
  const [reminders, setReminders] = useState<SerializedReminder[]>(initialReminders);
  const [tab, setTab] = useState<"all" | "overdue" | "due_soon" | "upcoming">("all");
  const [search, setSearch] = useState(initialSearch);
  const [viewMode, setViewMode] = useState<"card" | "list">("card");

  const [feedState, setFeedState] = useState<{
    loading: boolean;
    configured: boolean;
    url: string | null;
  }>({ loading: true, configured: false, url: null });
  const [copiedFeed, setCopiedFeed] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedReminder | null>(null);
  const [advanceTarget, setAdvanceTarget] = useState<SerializedReminder | null>(null);
  const [recordExpense, setRecordExpense] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerializedReminder | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/reminders/feed-url", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { configured?: boolean; url?: string | null } | null) => {
        if (!active) return;
        setFeedState({
          loading: false,
          configured: Boolean(json?.configured && json?.url),
          url: json?.url ?? null,
        });
      })
      .catch(() => {
        if (active) setFeedState({ loading: false, configured: false, url: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let monthlyBDT = 0;
    for (const r of reminders) {
      if (r.daysUntilDue < 0) overdue += 1;
      else if (r.daysUntilDue <= 7) dueSoon += 1;
      if (r.currency === "BDT") {
        if (r.billingCycle === "monthly") monthlyBDT += r.cost;
        else if (r.billingCycle === "quarterly") monthlyBDT += r.cost / 3;
        else if (r.billingCycle === "yearly") monthlyBDT += r.cost / 12;
      }
    }
    return { total: reminders.length, overdue, dueSoon, monthlyBDT };
  }, [reminders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reminders.filter((r) => {
      if (tab === "overdue" && r.daysUntilDue >= 0) return false;
      if (tab === "due_soon" && (r.daysUntilDue < 0 || r.daysUntilDue > 7)) return false;
      if (tab === "upcoming" && r.daysUntilDue <= 7) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.provider ?? "").toLowerCase().includes(q) ||
        (r.clientName ?? "").toLowerCase().includes(q)
      );
    });
  }, [reminders, tab, search]);

  async function refreshReminders() {
    const res = await listReminders();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setReminders(res.data);
  }

  async function confirmAdvance() {
    if (!advanceTarget) return;
    setAdvancing(true);
    const res = await completeAndAdvanceReminder(advanceTarget.id, { recordExpense });
    setAdvancing(false);
    setAdvanceTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.data.expenseLogged
        ? `Advanced to ${formatDate(res.data.nextDueDate)} & logged ledger expense.`
        : `Advanced to ${formatDate(res.data.nextDueDate)}.`
    );
    await refreshReminders();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteReminder(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Reminder deleted.");
    await refreshReminders();
  }

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Bell className="h-5 w-5" />}
        title="Reminders & Renewals"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {kpis.total} Active
          </Badge>
        }
        description="Track utility bills, office renewals, client domains, and live RFC-5545 iCal alerts."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Add Reminder
          </Button>
        }
      />

      {/* v1 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
                Total Active
              </p>
              <p className="text-3xl font-bold">{kpis.total}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 flex items-center justify-center">
              <Bell className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
                Overdue
              </p>
              <p className="text-3xl font-bold text-rose-500">{kpis.overdue}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
                Due ≤ 7 Days
              </p>
              <p className="text-3xl font-bold text-amber-500">{kpis.dueSoon}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
                Est. Monthly OpEx
              </p>
              <p className="text-2xl font-bold font-mono text-primary">
                {formatCurrency(kpis.monthlyBDT, "BDT")}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Calendar Subscription Banner */}
      <Card className="bg-gradient-to-br from-primary/5 via-card/60 to-card/45 border border-primary/20 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" /> Live Calendar Feed Subscription (.ics)
          </CardTitle>
          <CardDescription className="text-xs">
            Subscribe in Google Calendar, Apple Calendar, or Outlook for real-time bill &amp; domain expiry alerts.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-1">
          {feedState.loading ? (
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading feed configuration...
            </div>
          ) : feedState.configured && feedState.url ? (
            <div className="flex gap-2">
              <Input
                readOnly
                value={feedState.url}
                placeholder="https://hq.codenextit.com/api/reminders/feed?key=..."
                className="font-mono text-xs bg-background/70"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (feedState.url) {
                    void navigator.clipboard.writeText(feedState.url);
                    setCopiedFeed(true);
                    toast.success("Live iCal subscription URL copied.");
                    setTimeout(() => setCopiedFeed(false), 2000);
                  }
                }}
                className="cursor-pointer shrink-0"
              >
                {copiedFeed ? (
                  <>
                    <Check className="h-4 w-4 mr-1.5 text-emerald-500" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-1.5" /> Copy URL
                  </>
                )}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-amber-600">
              Calendar feed is currently disabled. Set{" "}
              <code className="px-1 rounded bg-muted">REMINDERS_FEED_SECRET</code> in your server environment to enable it.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Tabs + Search */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl">
          <div className="overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[700px] md:grid-cols-4 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Bell className="h-4 w-4" /> All ({kpis.total})
              </TabsTrigger>
              <TabsTrigger
                value="overdue"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <AlertTriangle className="h-4 w-4" /> Overdue ({kpis.overdue})
              </TabsTrigger>
              <TabsTrigger
                value="due_soon"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Clock className="h-4 w-4" /> Due Soon ({kpis.dueSoon})
              </TabsTrigger>
              <TabsTrigger
                value="upcoming"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Upcoming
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
                placeholder="Search name, category, provider..."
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
                No reminders match your current filter.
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
                  <CardTitle className="text-base">Scheduled Reminders ({filtered.length})</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-muted/30">
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Reminder
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Category / Cycle
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Due Date
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Cost
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pager.pageItems.map((r) => {
                      const badge = dueBadge(r.daysUntilDue);
                      return (
                        <TableRow key={r.id} className="hover:bg-muted/20 transition-colors">
                          <TableCell>
                            <div className="font-semibold text-sm">{r.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {r.provider ?? "—"} · {r.clientName ?? "Internal / Office"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="secondary" className="text-[10px] capitalize">
                                {r.category.replace(/_/g, " ")}
                              </Badge>
                              <Badge variant="outline" className="text-[10px] capitalize">
                                {r.billingCycle.replace(/_/g, " ")}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="text-xs font-medium">
                              {formatDate(r.dueDate)}
                              {r.dueTime ? ` · ${r.dueTime}` : ""}
                            </div>
                            <Badge variant="outline" className={`text-[10px] mt-0.5 ${badge.cls}`}>
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {formatCurrency(r.cost, r.currency)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRecordExpense(true);
                                  setAdvanceTarget(r);
                                }}
                                className="h-8 text-xs cursor-pointer"
                              >
                                <FastForward className="h-3.5 w-3.5 mr-1" /> Complete &amp; Advance
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => {
                                  setEditing(r);
                                  setSheetOpen(true);
                                }}
                                className="h-8 w-8 cursor-pointer"
                                title="Edit Reminder"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeleteTarget(r)}
                                className="h-8 w-8 text-destructive cursor-pointer"
                                title="Delete Reminder"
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
                {pager.pageItems.map((r) => {
                  const badge = dueBadge(r.daysUntilDue);
                  return (
                    <Card
                      key={r.id}
                      className="group bg-card/75 border border-primary/12 cnit-glow-surface transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 flex flex-col"
                    >
                      <CardContent className="p-4 space-y-3 flex-1 flex flex-col">
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/15">
                              <Bell className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-sm truncate">{r.name}</div>
                              <div className="text-xs text-muted-foreground truncate">
                                {r.provider ?? "—"} · {r.clientName ?? "Internal / Office"}
                              </div>
                            </div>
                          </div>
                          <Badge variant="outline" className={`text-[10px] shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="secondary" className="text-[10px] capitalize">
                            {r.category.replace(/_/g, " ")}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {r.billingCycle.replace(/_/g, " ")}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto pt-1">
                          <span>
                            Due: {formatDate(r.dueDate)}
                            {r.dueTime ? ` · ${r.dueTime}` : ""}
                          </span>
                          <span className="font-mono text-sm font-bold text-foreground">
                            {formatCurrency(r.cost, r.currency)}
                          </span>
                        </div>
                        <div className="flex gap-2 pt-2.5 border-t border-border/40">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRecordExpense(true);
                              setAdvanceTarget(r);
                            }}
                            className="flex-1 h-8 text-xs cursor-pointer"
                          >
                            <FastForward className="h-3.5 w-3.5 mr-1" /> Complete &amp; Advance
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(r);
                              setSheetOpen(true);
                            }}
                            className="h-8 px-2 cursor-pointer"
                            title="Edit Reminder"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(r)}
                            className="h-8 px-2 text-destructive cursor-pointer"
                            title="Delete Reminder"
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

      <ReminderFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        allReminders={reminders}
        clients={clients}
        domains={domains}
        onSaved={refreshReminders}
      />

      <AlertDialog
        open={Boolean(advanceTarget)}
        onOpenChange={(o) => !o && setAdvanceTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Complete &amp; Advance &ldquo;{advanceTarget?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Marks the current {advanceTarget?.billingCycle} cycle complete and rolls the next due date forward automatically.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {advanceTarget && advanceTarget.cost > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/20 p-3">
              <span className="text-xs font-medium">
                Log {formatCurrency(advanceTarget.cost, advanceTarget.currency)} expense to Ledger
              </span>
              <Switch
                checked={recordExpense}
                onCheckedChange={setRecordExpense}
                aria-label="Log reminder payment expense"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmAdvance}
              disabled={advancing}
              className="cursor-pointer"
            >
              {advancing && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Complete &amp; Advance
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Reminder &ldquo;{deleteTarget?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the recurring reminder from both the tracker and the iCal feed.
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
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
