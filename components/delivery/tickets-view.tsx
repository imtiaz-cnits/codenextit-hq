"use client";

import * as React from "react";
import { TicketPriority, TicketStatus } from "@prisma/client";
import {
  AlertCircle,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createStaffTicket,
  deleteTicket,
  listStaffTickets,
  type StaffTicketsPageData,
  type TicketSummaryDto,
} from "@/app/actions/tickets";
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
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TicketDetailSheet } from "./ticket-detail-sheet";

interface TicketsViewProps {
  initialData: StaffTicketsPageData;
}

type StatusFilterKey = "ALL" | TicketStatus;

const STATUS_PILLS: Array<{ key: StatusFilterKey; label: string }> = [
  { key: "ALL", label: "All" },
  { key: TicketStatus.OPEN, label: "Open" },
  { key: TicketStatus.IN_PROGRESS, label: "In Progress" },
  { key: TicketStatus.WAITING_CLIENT, label: "Waiting Client" },
  { key: TicketStatus.RESOLVED, label: "Resolved" },
  { key: TicketStatus.CLOSED, label: "Closed" },
];

function statusBadgeClass(s: TicketStatus): string {
  switch (s) {
    case TicketStatus.OPEN:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case TicketStatus.IN_PROGRESS:
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    case TicketStatus.WAITING_CLIENT:
      return "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30";
    case TicketStatus.RESOLVED:
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case TicketStatus.CLOSED:
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function priorityBadgeClass(p: TicketPriority): string {
  switch (p) {
    case TicketPriority.CRITICAL:
      return "bg-destructive/15 text-destructive border-destructive/30";
    case TicketPriority.HIGH:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case TicketPriority.LOW:
      return "bg-muted text-muted-foreground border-border";
    case TicketPriority.NORMAL:
    default:
      return "bg-primary/10 text-primary border-primary/25";
  }
}

function priorityIconTone(p: TicketPriority): string {
  switch (p) {
    case TicketPriority.CRITICAL:
      return "bg-destructive/10 text-destructive border-destructive/20";
    case TicketPriority.HIGH:
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    case TicketPriority.NORMAL:
      return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
    case TicketPriority.LOW:
    default:
      return "bg-muted text-muted-foreground border-border/50";
  }
}

export function TicketsView({ initialData }: TicketsViewProps) {
  const [data, setData] = React.useState<StaffTicketsPageData>(initialData);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilterKey>("ALL");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");
  const [activeTicketId, setActiveTicketId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [clientId, setClientId] = React.useState("__NONE__");
  const [projectId, setProjectId] = React.useState("__NONE__");
  const [priority, setPriority] = React.useState<TicketPriority>(TicketPriority.NORMAL);
  const [saving, setSaving] = React.useState(false);

  const [deletingTarget, setDeletingTarget] = React.useState<TicketSummaryDto | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const refresh = React.useCallback(async () => {
    const res = await listStaffTickets();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }, []);

  const counts = React.useMemo(() => {
    const map: Record<StatusFilterKey, number> = {
      ALL: data.tickets.length,
      [TicketStatus.OPEN]: 0,
      [TicketStatus.IN_PROGRESS]: 0,
      [TicketStatus.WAITING_CLIENT]: 0,
      [TicketStatus.RESOLVED]: 0,
      [TicketStatus.CLOSED]: 0,
    };
    for (const t of data.tickets) {
      map[t.status] += 1;
    }
    return map;
  }, [data.tickets]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        (t.clientName ?? "").toLowerCase().includes(q) ||
        (t.projectName ?? "").toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.tickets, statusFilter, priorityFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createStaffTicket({
        subject: subject.trim(),
        description: description.trim() || null,
        clientId: clientId === "__NONE__" ? null : clientId,
        projectId: projectId === "__NONE__" ? null : projectId,
        priority,
        status: TicketStatus.OPEN,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Support ticket created");
      setCreateOpen(false);
      setSubject("");
      setDescription("");
      setClientId("__NONE__");
      setProjectId("__NONE__");
      setPriority(TicketPriority.NORMAL);
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await deleteTicket(deletingTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Ticket deleted");
      if (activeTicketId === deletingTarget.id) setActiveTicketId(null);
      setDeletingTarget(null);
      await refresh();
    } finally {
      setDeleting(false);
    }
  };

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      {/* Header */}
      <PageHeroBanner
        icon={<MessageSquare className="h-5 w-5" />}
        title="Support Tickets"
        description="Client-reported issues, inbound webhooks, and internal engineering threads."
        actions={
          <Button
            type="button"
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Ticket
          </Button>
        }
      />

      {/* Signature v1 Clickable Status Filter Pill Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STATUS_PILLS.map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={cn(
                "rounded-xl border p-3.5 text-left transition-all duration-200 cursor-pointer",
                active
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-card/70 border-primary/12 cnit-glow-surface hover:bg-accent/50 hover:border-primary/30"
              )}
            >
              <div
                className={cn(
                  "text-[10px] uppercase font-bold tracking-wider",
                  active ? "text-primary-foreground/80" : "text-muted-foreground"
                )}
              >
                {pill.label}
              </div>
              <div className="text-2xl font-bold font-mono mt-1">{counts[pill.key]}</div>
            </button>
          );
        })}
      </div>

      {/* Glassmorphic Filter Bar */}
      <div className="bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, client, project, description..."
            className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
          />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
        </div>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="h-9 w-full sm:w-44 bg-background/60">
            <SelectValue placeholder="All Priorities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Priorities</SelectItem>
            <SelectItem value={TicketPriority.CRITICAL}>Critical</SelectItem>
            <SelectItem value={TicketPriority.HIGH}>High</SelectItem>
            <SelectItem value={TicketPriority.NORMAL}>Normal</SelectItem>
            <SelectItem value={TicketPriority.LOW}>Low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            No support tickets match the current view.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="hidden md:block">
            <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
              <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Support Queue ({filtered.length})
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  Click any ticket to open conversation &amp; internal notes
                </span>
              </CardHeader>
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Subject &amp; Client
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Priority
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Status
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Replies
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Updated
                    </TableHead>
                    <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pageItems.map((t) => (
                    <TableRow
                      key={t.id}
                      onClick={() => setActiveTicketId(t.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div
                            className={cn(
                              "h-8 w-8 rounded-full border flex items-center justify-center shrink-0",
                              priorityIconTone(t.priority)
                            )}
                          >
                            <AlertCircle className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-foreground truncate max-w-[360px]">
                              {t.subject}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {t.clientName ?? "General / Webhook"}
                              {t.projectName ? ` • ${t.projectName}` : ""}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-xs", priorityBadgeClass(t.priority))}
                        >
                          {t.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-xs capitalize", statusBadgeClass(t.status))}
                        >
                          {t.status.replace(/_/g, " ").toLowerCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2 py-0.5">
                          <MessageSquare className="h-3 w-3 text-muted-foreground" />
                          {t.commentCount}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {formatDate(t.updatedAt)}
                      </TableCell>
                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs mr-1"
                          onClick={() => setActiveTicketId(t.id)}
                        >
                          Open Thread
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeletingTarget(t)}
                          title="Delete ticket"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>

          <div className="md:hidden space-y-3">
            {pager.pageItems.map((t) => (
              <Card
                key={t.id}
                onClick={() => setActiveTicketId(t.id)}
                className="group overflow-hidden transition-all duration-300 bg-card/75 border border-primary/12 cursor-pointer"
              >
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "h-8 w-8 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                          priorityIconTone(t.priority)
                        )}
                      >
                        <AlertCircle className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{t.subject}</div>
                        <div className="text-xs text-muted-foreground">
                          {t.clientName ?? "General"} • {formatDate(t.updatedAt)}
                        </div>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px] shrink-0", statusBadgeClass(t.status))}
                    >
                      {t.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div
                    className="flex items-center justify-between pt-2 border-t border-border/40"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", priorityBadgeClass(t.priority))}
                    >
                      {t.priority}
                    </Badge>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setActiveTicketId(t.id)}
                      >
                        Open ({t.commentCount})
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        onClick={() => setDeletingTarget(t)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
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

      {/* Create Ticket Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-lg">
          <div className="py-3 px-6 border-b border-border/40 shrink-0">
            <SheetHeader>
              <SheetTitle>Create Support Ticket</SheetTitle>
              <SheetDescription>
                Open a tracked support issue linked to a client and project.
              </SheetDescription>
            </SheetHeader>
          </div>

          <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="t-subject">Subject</Label>
                <Input
                  id="t-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. SSL renewal warning on client portal"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="t-client">Client</Label>
                  <Select value={clientId} onValueChange={setClientId}>
                    <SelectTrigger id="t-client">
                      <SelectValue placeholder="Select client" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Unlinked / Internal</SelectItem>
                      {data.clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-priority">Priority</Label>
                  <Select
                    value={priority}
                    onValueChange={(v) => setPriority(v as TicketPriority)}
                  >
                    <SelectTrigger id="t-priority">
                      <SelectValue placeholder="Priority" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TicketPriority.LOW}>Low</SelectItem>
                      <SelectItem value={TicketPriority.NORMAL}>Normal</SelectItem>
                      <SelectItem value={TicketPriority.HIGH}>High</SelectItem>
                      <SelectItem value={TicketPriority.CRITICAL}>Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-project">Project (Optional)</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger id="t-project">
                    <SelectValue placeholder="Select project" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">No specific project</SelectItem>
                    {data.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-desc">Issue Details</Label>
                <Textarea
                  id="t-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Steps to reproduce, affected URL, error screenshot details..."
                />
              </div>
            </div>

            <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
              <SheetFooter>
                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? "Creating..." : "Create Ticket"}
                </Button>
              </SheetFooter>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      <TicketDetailSheet
        ticketId={activeTicketId}
        open={activeTicketId !== null}
        onOpenChange={(open) => {
          if (!open) setActiveTicketId(null);
        }}
        onUpdated={() => void refresh()}
      />

      <AlertDialog
        open={deletingTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingTarget(null);
        }}
      >
        <AlertDialogContent className="p-5 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Support Ticket?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove “{deletingTarget?.subject}” and all comments in its
              thread.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete Ticket"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
