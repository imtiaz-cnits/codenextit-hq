"use client";

import { useMemo, useState } from "react";
import type { AgreementStatus } from "@prisma/client";
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Edit,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  deleteAgreement,
  listAgreements,
  toggleAgreementInstallmentStatus,
  type SerializedAgreement,
} from "@/app/actions/agreements";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import { AgreementFormSheet } from "./agreement-form-sheet";

interface AgreementsViewProps {
  initialAgreements: SerializedAgreement[];
  clients: Array<{ id: string; companyName: string }>;
  projects: Array<{ id: string; name: string; clientId: string | null }>;
  initialClientFilter?: string;
}

function statusBadgeStyle(status: AgreementStatus): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    case "COMPLETED":
      return "bg-sky-500/10 text-sky-600 border-sky-500/20";
    case "TERMINATED":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function AgreementsView({
  initialAgreements,
  clients,
  projects,
  initialClientFilter = "all",
}: AgreementsViewProps) {
  const [agreements, setAgreements] = useState<SerializedAgreement[]>(initialAgreements);
  const [statusTab, setStatusTab] = useState<"ALL" | AgreementStatus>("ALL");
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState(initialClientFilter);
  const [viewMode, setViewMode] = useState<"card" | "list">("card");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedAgreement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedAgreement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyInstallmentIdx, setBusyInstallmentIdx] = useState<number | null>(null);

  const selected = useMemo(
    () => (selectedId ? agreements.find((a) => a.id === selectedId) ?? null : null),
    [selectedId, agreements]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agreements.filter((ag) => {
      if (statusTab !== "ALL" && ag.status !== statusTab) return false;
      if (clientFilter !== "all" && ag.clientId !== clientFilter) return false;
      if (!q) return true;
      return (
        ag.title.toLowerCase().includes(q) ||
        ag.clientName.toLowerCase().includes(q) ||
        (ag.projectName ?? "").toLowerCase().includes(q)
      );
    });
  }, [agreements, statusTab, clientFilter, search]);

  async function refreshAgreements() {
    const res = await listAgreements();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setAgreements(res.data);
  }

  async function handleToggleInstallment(agreementId: string, idx: number) {
    setBusyInstallmentIdx(idx);
    const res = await toggleAgreementInstallmentStatus(agreementId, idx);
    setBusyInstallmentIdx(null);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    setAgreements((prev) =>
      prev.map((a) =>
        a.id === agreementId ? { ...a, customInstallments: res.data.customInstallments } : a
      )
    );
    toast.success("Installment status updated.");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteAgreement(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setSelectedId(null);
    toast.success("Agreement deleted.");
    await refreshAgreements();
  }

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<FileSpreadsheet className="h-5 w-5" />}
        title="Client Agreements"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {agreements.length} Total
          </Badge>
        }
        description="Manage client contracts, setup fees, recurring maintenance retainers, and custom milestones."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> New Agreement
          </Button>
        }
      />

      <Tabs
        value={statusTab}
        onValueChange={(v) => setStatusTab(v as "ALL" | AgreementStatus)}
        className="space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl">
          <div className="overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[750px] md:grid-cols-5 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
              <TabsTrigger
                value="ALL"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <FileSpreadsheet className="h-4 w-4" /> All ({agreements.length})
              </TabsTrigger>
              <TabsTrigger
                value="ACTIVE"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Active
              </TabsTrigger>
              <TabsTrigger
                value="DRAFT"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Clock className="h-4 w-4" /> Draft
              </TabsTrigger>
              <TabsTrigger
                value="COMPLETED"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <FileText className="h-4 w-4" /> Completed
              </TabsTrigger>
              <TabsTrigger
                value="TERMINATED"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <XCircle className="h-4 w-4" /> Terminated
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search agreements..."
                className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
              />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
            </div>
            <Select value={clientFilter} onValueChange={setClientFilter}>
              <SelectTrigger className="w-full sm:w-44 cursor-pointer">
                <SelectValue placeholder="All Clients" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value={statusTab} className="outline-none">
          {filtered.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-16 text-center space-y-2 text-muted-foreground">
                <FileText className="h-10 w-10 mx-auto opacity-50" />
                <p className="font-semibold text-foreground">No Agreements Found</p>
                <p className="text-sm">
                  Create a client agreement to track setup terms, retainers, and custom milestones.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div
                className={
                  viewMode === "card"
                    ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
                    : "grid grid-cols-1 gap-3 md:hidden"
                }
              >
              {pager.pageItems.map((ag) => {
                const paidInst = ag.customInstallments.filter((i) => i.status === "paid").length;
                return (
                  <Card
                    key={ag.id}
                    onClick={() => setSelectedId(ag.id)}
                    className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12 cursor-pointer"
                  >
                    <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0 gap-2">
                      <div className="space-y-1 min-w-0">
                        <CardTitle className="text-base font-semibold truncate group-hover:text-primary transition-colors">
                          {ag.title}
                        </CardTitle>
                        <CardDescription className="text-xs flex items-center gap-1 truncate">
                          <User className="h-3 w-3 shrink-0" /> {ag.clientName}
                        </CardDescription>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 capitalize text-[10px] ${statusBadgeStyle(ag.status)}`}
                      >
                        {ag.status.toLowerCase()}
                      </Badge>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-2 gap-3 bg-muted/30 rounded-xl p-3 border border-border/40 text-xs">
                        <div>
                          <div className="text-[10px] uppercase text-muted-foreground font-medium">
                            Setup Fee
                          </div>
                          <div className="font-semibold font-mono mt-0.5">
                            {formatCurrency(ag.setupFee, "BDT")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-muted-foreground font-medium">
                            Maintenance Fee
                          </div>
                          <div className="font-semibold font-mono mt-0.5">
                            {formatCurrency(ag.maintenanceFee, "BDT")}/mo
                          </div>
                        </div>
                        <div className="col-span-2 border-t border-border/40 pt-2 flex justify-between items-center">
                          <span className="text-muted-foreground font-medium">
                            Advance Percentage
                          </span>
                          <span className="font-semibold">{ag.advancePercentage}%</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> Start: {formatDate(ag.startDate)}
                        </span>
                        {ag.customInstallments.length > 0 ? (
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-medium px-2 py-0 h-5"
                          >
                            {paidInst}/{ag.customInstallments.length} milestones
                          </Badge>
                        ) : (
                          ag.endDate && <span>End: {formatDate(ag.endDate)}</span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
              <Card
                className={
                  viewMode === "list"
                    ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
                    : "hidden"
                }
              >
                <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
                  <CardTitle className="text-base">Agreements ({filtered.length})</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-muted/30">
                      <TableHead>Agreement &amp; Client</TableHead>
                      <TableHead>Start / End</TableHead>
                      <TableHead className="text-right">Setup Fee</TableHead>
                      <TableHead className="text-right">Maintenance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Milestones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pager.pageItems.map((ag) => {
                      const paidInst = ag.customInstallments.filter(
                        (i) => i.status === "paid"
                      ).length;
                      return (
                        <TableRow
                          key={ag.id}
                          onClick={() => setSelectedId(ag.id)}
                          className="cursor-pointer hover:bg-muted/20 transition-colors"
                        >
                          <TableCell>
                            <div className="font-semibold text-sm">{ag.title}</div>
                            <div className="text-xs text-muted-foreground">{ag.clientName}</div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            <div>Start: {formatDate(ag.startDate)}</div>
                            {ag.endDate && <div>End: {formatDate(ag.endDate)}</div>}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {formatCurrency(ag.setupFee, "BDT")}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {formatCurrency(ag.maintenanceFee, "BDT")}/mo
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`capitalize text-[10px] ${statusBadgeStyle(ag.status)}`}
                            >
                              {ag.status.toLowerCase()}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">
                            {ag.customInstallments.length > 0
                              ? `${paidInst}/${ag.customInstallments.length}`
                              : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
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

      {/* Compact Detail Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="sm:max-w-[540px] rounded-2xl p-5 space-y-3">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle className="text-xl">{selected.title}</DialogTitle>
                    <DialogDescription className="flex items-center gap-1 mt-0.5">
                      <User className="h-3.5 w-3.5" /> Client: {selected.clientName}
                    </DialogDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={`capitalize ${statusBadgeStyle(selected.status)}`}
                  >
                    {selected.status.toLowerCase()}
                  </Badge>
                </div>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                {selected.projectName && (
                  <div className="flex items-center gap-2 rounded-lg border border-border/50 bg-accent/25 px-3 py-2 text-xs">
                    <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-semibold">Linked Project:</span> {selected.projectName}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 rounded-xl border border-border/50 bg-muted/20 p-3.5 text-xs">
                  <div className="border-r border-border/40 pr-2">
                    <div className="text-muted-foreground uppercase text-[10px]">Setup Fee</div>
                    <div className="font-bold font-mono text-base mt-0.5">
                      {formatCurrency(selected.setupFee, "BDT")}
                    </div>
                  </div>
                  <div className="pl-1">
                    <div className="text-muted-foreground uppercase text-[10px]">
                      Advance Payment
                    </div>
                    <div className="font-bold font-mono text-base mt-0.5">
                      {selected.advancePercentage}% (
                      {formatCurrency((selected.setupFee * selected.advancePercentage) / 100, "BDT")}
                      )
                    </div>
                  </div>
                  <div className="border-t border-r border-border/40 pt-2.5 pr-2">
                    <div className="text-muted-foreground uppercase text-[10px]">
                      Maintenance Fee
                    </div>
                    <div className="font-semibold font-mono text-primary text-sm mt-0.5">
                      {formatCurrency(selected.maintenanceFee, "BDT")} / month
                    </div>
                  </div>
                  <div className="border-t border-border/40 pt-2.5 pl-1">
                    <div className="text-muted-foreground uppercase text-[10px]">Billing Day</div>
                    <div className="font-semibold text-sm mt-0.5">
                      Day {selected.maintenanceBillingDay} of every month
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Custom Installments (Click status to toggle)
                  </div>
                  {selected.customInstallments.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No custom installments added.</p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                      {selected.customInstallments.map((inst, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-muted/25 p-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{inst.label}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Due: {inst.dueDate ? formatDate(inst.dueDate) : "—"}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold">{formatCurrency(inst.amount, "BDT")}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant={inst.status === "paid" ? "default" : "outline"}
                              disabled={busyInstallmentIdx === idx}
                              onClick={() => void handleToggleInstallment(selected.id, idx)}
                              className="h-6 px-2 text-[10px] capitalize cursor-pointer"
                            >
                              {busyInstallmentIdx === idx ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                inst.status
                              )}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-between text-xs text-muted-foreground border-t border-border/40 pt-2">
                  <span>Start: {formatDate(selected.startDate)}</span>
                  <span>End: {selected.endDate ? formatDate(selected.endDate) : "Ongoing"}</span>
                </div>
              </div>

              <DialogFooter className="gap-2 pt-2 border-t border-border/40">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedId(null);
                    setEditing(selected);
                    setSheetOpen(true);
                  }}
                  className="cursor-pointer"
                >
                  <Edit className="h-3.5 w-3.5 mr-1.5" /> Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteTarget(selected)}
                  className="cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AgreementFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        clients={clients}
        projects={projects}
        onSaved={refreshAgreements}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Agreement &ldquo;{deleteTarget?.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the agreement record. Linked invoices remain untouched.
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
              Delete Agreement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
