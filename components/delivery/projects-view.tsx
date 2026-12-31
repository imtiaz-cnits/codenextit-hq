"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ProjectCategory, ProjectStatus } from "@prisma/client";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Edit,
  FolderKanban,
  Globe,
  Layers,
  LayoutGrid,
  MessageSquare,
  MessagesSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Table as TableIcon,
  Trash2,
  Users,
} from "lucide-react";
import { formatDaysAgo, formatShortDisplayDate } from "@/lib/project-hub";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  deleteProject,
  listProjects,
  updateProjectStatus,
  type ProjectDto,
  type ProjectsPageData,
} from "@/app/actions/projects";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate, formatRelativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProjectFormSheet } from "./project-form-sheet";

interface ProjectsViewProps {
  initialData: ProjectsPageData;
}

const CATEGORY_LABEL: Record<ProjectCategory, string> = {
  MERN: "MERN",
  LARAVEL_PHP: "Laravel / PHP",
  WORDPRESS: "WordPress",
  UI_UX: "UI / UX",
  TECHNICAL_SEO: "Technical SEO",
  GEO: "GEO",
  AEO: "AEO",
  SCHEMA_AUDIT: "Schema Audit",
  OTHER: "Other",
};

function statusClass(status: ProjectStatus): string {
  switch (status) {
    case ProjectStatus.ACTIVE:
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case ProjectStatus.COMPLETED:
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    case ProjectStatus.ON_HOLD:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case ProjectStatus.CANCELLED:
      return "bg-destructive/15 text-destructive border-destructive/30";
    case ProjectStatus.PLANNING:
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function ProjectsView({ initialData }: ProjectsViewProps) {
  const router = useRouter();
  const [data, setData] = React.useState<ProjectsPageData>(initialData);
  const [statusTab, setStatusTab] = React.useState<string>("ALL");
  const [viewMode, setViewMode] = React.useState<"cards" | "table">("cards");
  const [search, setSearch] = React.useState("");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProjectDto | null>(null);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = React.useState<ProjectDto | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const refresh = React.useCallback(async () => {
    const res = await listProjects();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }, []);

  const selectedProject = React.useMemo(
    () => data.projects.find((p) => p.id === selectedProjectId) ?? null,
    [data.projects, selectedProjectId]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (statusTab !== "ALL" && p.status !== statusTab) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.clientName ?? "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.projects, statusTab, search]);

  const counts = React.useMemo(() => {
    const active = data.projects.filter((p) => p.status === ProjectStatus.ACTIVE).length;
    const planning = data.projects.filter((p) => p.status === ProjectStatus.PLANNING).length;
    const completed = data.projects.filter((p) => p.status === ProjectStatus.COMPLETED).length;
    const totalHours = data.projects.reduce((s, p) => s + p.loggedHours, 0);
    return { active, planning, completed, totalHours };
  }, [data.projects]);

  const handleQuickStatus = async (project: ProjectDto, nextStatus: ProjectStatus) => {
    const res = await updateProjectStatus(project.id, nextStatus);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Project status updated");
    await refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await deleteProject(deletingTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Project deleted");
      if (selectedProjectId === deletingTarget.id) {
        setSelectedProjectId(null);
      }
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
        icon={<MessagesSquare className="h-5 w-5" />}
        title="Project Hub"
        description="Client deliveries, daily task tracking, and real-time project communication."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden md:flex items-center h-10 gap-1 rounded-xl border border-border/60 p-1 bg-background/70 shrink-0">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "cards" ? "secondary" : "ghost"}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                onClick={() => setViewMode("cards")}
              >
                <LayoutGrid className="h-4 w-4 mr-1.5" />
                Cards
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                onClick={() => setViewMode("table")}
              >
                <TableIcon className="h-4 w-4 mr-1.5" />
                Table
              </Button>
            </div>
          <Button
            type="button"
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Project
          </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Projects
              </p>
              <div className="text-3xl font-bold font-mono">{data.projects.length}</div>
              <p className="text-xs text-muted-foreground">{counts.planning} in planning</p>
            </div>
            <div className="hidden sm:flex h-10 w-10 rounded-xl border border-primary/25 bg-primary/10 text-primary items-center justify-center shrink-0">
              <FolderKanban className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Delivery
              </p>
              <div className="text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {counts.active}
              </div>
              <p className="text-xs text-muted-foreground">Currently in flight</p>
            </div>
            <div className="hidden sm:flex h-10 w-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 items-center justify-center shrink-0">
              <PlayCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Completed
              </p>
              <div className="text-3xl font-bold font-mono text-sky-600 dark:text-sky-400">
                {counts.completed}
              </div>
              <p className="text-xs text-muted-foreground">Delivered engagements</p>
            </div>
            <div className="hidden sm:flex h-10 w-10 rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400 items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tracked Time
              </p>
              <div className="text-3xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {counts.totalHours.toFixed(1)}h
              </div>
              <p className="text-xs text-muted-foreground">Across all project tasks</p>
            </div>
            <div className="hidden sm:flex h-10 w-10 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs & Glassmorphic Search Bar */}
      <div className="bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={statusTab} onValueChange={setStatusTab}>
          <div className="overflow-x-auto pb-1 -mx-2 px-2 md:mx-0 md:px-0 md:pb-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[640px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap md:grid-cols-4">
              <TabsTrigger
                value="ALL"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Layers className="h-4 w-4" />
                All ({data.projects.length})
              </TabsTrigger>
              <TabsTrigger
                value={ProjectStatus.ACTIVE}
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <PlayCircle className="h-4 w-4" />
                Active ({counts.active})
              </TabsTrigger>
              <TabsTrigger
                value={ProjectStatus.ON_HOLD}
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <PauseCircle className="h-4 w-4" />
                On Hold
              </TabsTrigger>
              <TabsTrigger
                value={ProjectStatus.COMPLETED}
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" />
                Completed ({counts.completed})
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project, client, stack..."
            className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
          />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
        </div>
      </div>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            No projects match the current filter.
          </CardContent>
        </Card>
      ) : viewMode === "cards" ? (
        /* Signature v1 3-Column Interactive Project Card Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {pager.pageItems.map((p) => {
            const allTodayDone =
              p.todayTaskTotal > 0 && p.todayTaskDone === p.todayTaskTotal;
            const liveTotal = p.dailyTaskTotal > 0 ? p.dailyTaskTotal : p.taskTotal;
            const liveDone = p.dailyTaskTotal > 0 ? p.dailyTaskDone : p.taskDone;
            const liveProgress =
              p.dailyTaskTotal > 0
                ? Math.round((p.dailyTaskDone / p.dailyTaskTotal) * 100)
                : p.progress;
            return (
            <Card
              key={p.id}
              onClick={() => router.push(`/projects/${p.id}`)}
              className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12 hover:border-primary/35 cursor-pointer flex flex-col"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <CardTitle className="text-base group-hover:text-primary transition-colors truncate">
                        {p.name}
                      </CardTitle>
                      {p.dailyTaskRemaining > 0 && (
                        <span
                          title={`${p.dailyTaskRemaining} task(s) remaining`}
                          className="inline-flex items-center rounded-full border border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400 px-2 py-0.5 text-[10px] font-bold shrink-0"
                        >
                          {p.dailyTaskRemaining} left
                        </span>
                      )}
                      {p.unreadCount > 0 && (
                        <span
                          title={`${p.unreadCount} unread message(s)`}
                          className="inline-flex items-center gap-1 rounded-full bg-[#564EE3] text-white px-2 py-0.5 text-[10px] font-bold font-mono shrink-0 shadow-xs"
                        >
                          <MessageSquare className="h-2.5 w-2.5" />
                          {p.unreadCount > 99 ? "99+" : p.unreadCount}
                        </span>
                      )}
                    </div>
                    <CardDescription className="text-xs mt-0.5 truncate">
                      {p.clientName ?? "Internal Engagement"}
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn("capitalize text-[10px] shrink-0", statusClass(p.status))}
                  >
                    {p.status.replace(/_/g, " ").toLowerCase()}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="text-[11px] font-medium">
                      {CATEGORY_LABEL[p.category]}
                    </Badge>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <Calendar className="h-3.5 w-3.5" />
                      {p.deadline ? formatDate(p.deadline) : "No deadline"}
                    </span>
                  </div>

                  {/* Linked Domain Badges (dynamic from Domain Tracker!) */}
                  {p.domains.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {p.domains.slice(0, 2).map((dom) => {
                        const urgent = dom.daysRemaining <= 30;
                        const expired = dom.daysRemaining < 0;
                        return (
                          <button
                            key={dom.id}
                            type="button"
                            onClick={() =>
                              router.push(`/domains?domain=${encodeURIComponent(dom.domainName)}`)
                            }
                            title={`Renewal: ${formatDate(dom.renewalDate)}`}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer",
                              expired
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 hover:bg-rose-500/20"
                                : urgent
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 hover:bg-amber-500/20"
                                  : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/18"
                            )}
                          >
                            <Globe className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate max-w-[140px]">{dom.domainName}</span>
                            <span className="opacity-80">
                              · {expired ? "Exp" : `${dom.daysRemaining}d`}
                            </span>
                          </button>
                        );
                      })}
                      {p.domains.length > 2 && (
                        <span className="text-[10px] font-medium text-muted-foreground">
                          +{p.domains.length - 2} more
                        </span>
                      )}
                    </div>
                  )}

                  {/* Created date + Today's Task Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <span className="text-muted-foreground truncate">
                      Created: {formatShortDisplayDate(p.createdAt)} • {formatDaysAgo(p.createdAt)}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-semibold px-2 py-0 h-5 shrink-0",
                        allTodayDone
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : p.todayTaskTotal > 0
                            ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25"
                            : "bg-muted/60 text-muted-foreground border-border/60"
                      )}
                    >
                      Today: {p.todayTaskDone}/{p.todayTaskTotal} Done
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Progress · {liveDone}/{liveTotal} tasks
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {liveProgress}%
                      </span>
                    </div>
                    <Progress value={liveProgress} className="h-1.5" />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border/40 pt-3 gap-2">
                  <div>
                    <div className="text-sm font-bold font-mono text-foreground">
                      {formatCurrency(p.budget, p.currency)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {p.loggedHours.toFixed(1)}h logged
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(p);
                        setSheetOpen(true);
                      }}
                      title="Edit project"
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingTarget(p);
                      }}
                      title="Delete project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            );
          })}
        </div>
      ) : (
        /* Optional Desktop Table View */
        <>
          <div className="hidden md:block">
            <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
              <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  All Projects ({filtered.length})
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  Click any row for project details
                </span>
              </CardHeader>
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Project & Client
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Category
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Status
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Progress & Tasks
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Budget
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Deadline
                    </TableHead>
                    <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pageItems.map((p) => (
                    <TableRow
                      key={p.id}
                      onClick={() => router.push(`/projects/${p.id}`)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm">{p.name}</span>
                          {p.dailyTaskRemaining > 0 && (
                            <span className="inline-flex items-center rounded-full border border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400 px-1.5 py-0.5 text-[10px] font-bold">
                              {p.dailyTaskRemaining} left
                            </span>
                          )}
                          {p.unreadCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#564EE3] text-white px-1.5 py-0.5 text-[10px] font-bold font-mono">
                              {p.unreadCount}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {p.clientName ?? "Internal"} • Created {formatShortDisplayDate(p.createdAt)} • Today: {p.todayTaskDone}/{p.todayTaskTotal}
                          {p.loggedHours > 0 ? ` • ${p.loggedHours.toFixed(1)}h logged` : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {CATEGORY_LABEL[p.category]}
                        </Badge>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Select
                          value={p.status}
                          onValueChange={(v) => void handleQuickStatus(p, v as ProjectStatus)}
                        >
                          <SelectTrigger
                            className={cn(
                              "h-7 w-[124px] text-xs font-medium",
                              statusClass(p.status)
                            )}
                          >
                            <SelectValue placeholder="Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ProjectStatus.PLANNING}>Planning</SelectItem>
                            <SelectItem value={ProjectStatus.ACTIVE}>Active</SelectItem>
                            <SelectItem value={ProjectStatus.ON_HOLD}>On Hold</SelectItem>
                            <SelectItem value={ProjectStatus.COMPLETED}>Completed</SelectItem>
                            <SelectItem value={ProjectStatus.CANCELLED}>Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="min-w-[160px]">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold">
                              {p.dailyTaskTotal > 0
                                ? Math.round((p.dailyTaskDone / p.dailyTaskTotal) * 100)
                                : p.progress}%
                            </span>
                            <span className="text-muted-foreground">
                              {p.dailyTaskTotal > 0 ? p.dailyTaskDone : p.taskDone}/
                              {p.dailyTaskTotal > 0 ? p.dailyTaskTotal : p.taskTotal} tasks
                            </span>
                          </div>
                          <Progress
                            value={
                              p.dailyTaskTotal > 0
                                ? Math.round((p.dailyTaskDone / p.dailyTaskTotal) * 100)
                                : p.progress
                            }
                            className="h-1.5"
                          />
                        </div>
                      </TableCell>
                      <TableCell className="font-mono font-semibold whitespace-nowrap">
                        {formatCurrency(p.budget, p.currency)}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {p.deadline ? formatDate(p.deadline) : "—"}
                      </TableCell>
                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditing(p);
                            setSheetOpen(true);
                          }}
                          title="Edit project"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeletingTarget(p)}
                          title="Delete project"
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

          <div className="md:hidden grid grid-cols-1 gap-3">
            {pager.pageItems.map((p) => (
              <Card
                key={p.id}
                onClick={() => router.push(`/projects/${p.id}`)}
                className="group overflow-hidden transition-all duration-300 bg-card/75 border border-primary/12 cursor-pointer"
              >
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="font-semibold text-sm truncate">{p.name}</div>
                        {p.dailyTaskRemaining > 0 && (
                          <span className="inline-flex items-center rounded-full border border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400 px-1.5 py-0.5 text-[9.5px] font-bold shrink-0">
                            {p.dailyTaskRemaining} left
                          </span>
                        )}
                        {p.unreadCount > 0 && (
                          <span className="inline-flex items-center rounded-full bg-[#564EE3] text-white px-1.5 py-0.5 text-[9.5px] font-bold font-mono shrink-0">
                            {p.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.clientName ?? "Internal"} • {CATEGORY_LABEL[p.category]}
                      </div>
                    </div>
                    <Badge variant="outline" className={cn("text-[10px]", statusClass(p.status))}>
                      {p.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] gap-2">
                    <span className="text-muted-foreground truncate">
                      Created: {formatShortDisplayDate(p.createdAt)} • {formatDaysAgo(p.createdAt)}
                    </span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-300 shrink-0">
                      Today: {p.todayTaskDone}/{p.todayTaskTotal} Done
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold">
                        {p.dailyTaskTotal > 0
                          ? Math.round((p.dailyTaskDone / p.dailyTaskTotal) * 100)
                          : p.progress}%
                      </span>
                      <span className="text-muted-foreground">
                        {p.dailyTaskTotal > 0 ? p.dailyTaskDone : p.taskDone}/
                        {p.dailyTaskTotal > 0 ? p.dailyTaskTotal : p.taskTotal} tasks • {p.loggedHours.toFixed(1)}h
                      </span>
                    </div>
                    <Progress
                      value={
                        p.dailyTaskTotal > 0
                          ? Math.round((p.dailyTaskDone / p.dailyTaskTotal) * 100)
                          : p.progress
                      }
                      className="h-1.5"
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        className="mt-3"
      />

        </>
      )}

      {/* v1 Quick Project Details Dialog */}
      <Dialog
        open={selectedProject !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedProjectId(null);
        }}
      >
        <DialogContent className="sm:max-w-xl p-5 rounded-2xl max-h-[90vh] overflow-y-auto">
          {selectedProject && (
            <>
              <DialogHeader>
                <div className="flex items-start justify-between gap-3 pr-6">
                  <div>
                    <DialogTitle className="text-xl">{selectedProject.name}</DialogTitle>
                    <DialogDescription className="mt-1">
                      {selectedProject.clientName ?? "Internal Engagement"} ·{" "}
                      {CATEGORY_LABEL[selectedProject.category]}
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => {
                        setSelectedProjectId(null);
                        setEditing(selectedProject);
                        setSheetOpen(true);
                      }}
                      title="Edit project"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeletingTarget(selectedProject)}
                      title="Delete project"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/50 bg-muted/20 p-4">
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                      Status
                    </p>
                    <Badge
                      variant="outline"
                      className={cn("capitalize text-xs", statusClass(selectedProject.status))}
                    >
                      {selectedProject.status.replace(/_/g, " ").toLowerCase()}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                      Deadline
                    </p>
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      {selectedProject.deadline ? (
                        <span>
                          {formatDate(selectedProject.deadline)}{" "}
                          <span className="text-xs text-muted-foreground font-normal">
                            ({formatRelativeDays(selectedProject.deadline)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Not set</span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                      Budget
                    </p>
                    <p className="text-lg font-bold font-mono text-primary">
                      {formatCurrency(selectedProject.budget, selectedProject.currency)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                      Logged Effort
                    </p>
                    <p className="text-sm font-semibold font-mono">
                      {selectedProject.loggedHours.toFixed(1)}h · {selectedProject.taskDone}/
                      {selectedProject.taskTotal} tasks
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Project Progress</span>
                    <span className="font-mono font-bold text-primary">
                      {selectedProject.progress}%
                    </span>
                  </div>
                  <Progress value={selectedProject.progress} className="h-2" />
                </div>

                {selectedProject.teamMembers.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                      <Users className="h-3 w-3" /> Assigned Team
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProject.teamMembers.map((member) => (
                        <Badge key={member} variant="secondary" className="text-xs">
                          {member}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {selectedProject.description && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                      Scope & Description
                    </p>
                    <div className="rounded-xl bg-muted/30 border border-border/50 p-3.5 text-sm leading-relaxed whitespace-pre-wrap">
                      {selectedProject.description}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ProjectFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        clients={data.clients}
        staffOptions={data.staffOptions}
        onSaved={() => void refresh()}
      />

      <AlertDialog
        open={deletingTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingTarget(null);
        }}
      >
        <AlertDialogContent className="p-5 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove “{deletingTarget?.name}” and all tasks/time logs inside
              it. Linked invoices and tickets will be preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete Project"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
