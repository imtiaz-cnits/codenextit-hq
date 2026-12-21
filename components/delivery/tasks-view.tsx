"use client";

import * as React from "react";
import { TaskPriority, TaskStatus } from "@prisma/client";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit,
  GripVertical,
  Layers,
  LayoutGrid,
  ListTodo,
  Play,
  Plus,
  Search,
  Square,
  Table as TableIcon,
  Tag,
  Timer,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  addTimeLog,
  deleteTask,
  listTasks,
  updateTaskStatus,
  type TaskDto,
  type TasksPageData,
} from "@/app/actions/tasks";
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
import { Input } from "@/components/ui/input";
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
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TaskDetailDialog } from "./task-detail-dialog";
import { TaskFormSheet } from "./task-form-sheet";

interface TasksViewProps {
  initialData: TasksPageData;
  initialProjectId?: string | null;
}

const KANBAN_STATUSES: Array<{ id: TaskStatus; label: string; tone: string }> = [
  { id: TaskStatus.TODO, label: "To Do", tone: "border-l-slate-400" },
  { id: TaskStatus.IN_PROGRESS, label: "In Progress", tone: "border-l-blue-500" },
  { id: TaskStatus.QA_TESTING, label: "QA Testing", tone: "border-l-amber-500" },
  { id: TaskStatus.CLIENT_REVIEW, label: "Client Review", tone: "border-l-purple-500" },
  { id: TaskStatus.DONE, label: "Done", tone: "border-l-emerald-500" },
];

function priorityClass(p: TaskPriority): string {
  switch (p) {
    case TaskPriority.CRITICAL:
      return "bg-destructive/15 text-destructive border-destructive/30";
    case TaskPriority.HIGH:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case TaskPriority.LOW:
      return "bg-muted text-muted-foreground border-border";
    case TaskPriority.NORMAL:
    default:
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
  }
}

function formatSeconds(s: number): string {
  if (s <= 0) return "0m";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function formatTimerClock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TasksView({ initialData, initialProjectId = null }: TasksViewProps) {
  const [data, setData] = React.useState<TasksPageData>(initialData);
  const [viewMode, setViewMode] = React.useState<"kanban" | "table">("kanban");
  const [scopeTab, setScopeTab] = React.useState<"ALL" | "MINE" | "OPEN" | "DONE">("ALL");
  const [projectFilter, setProjectFilter] = React.useState<string>(initialProjectId ?? "ALL");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TaskDto | null>(null);
  const [detailTaskId, setDetailTaskId] = React.useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = React.useState<TaskDto | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [activeDragId, setActiveDragId] = React.useState<string | null>(null);
  const [timerTaskId, setTimerTaskId] = React.useState<string | null>(null);
  const [timerStartedAt, setTimerStartedAt] = React.useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [stoppingTimer, setStoppingTimer] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  React.useEffect(() => {
    if (!timerStartedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => setElapsedSec(Math.floor((Date.now() - timerStartedAt) / 1000));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [timerStartedAt]);

  const refresh = React.useCallback(async () => {
    const res = await listTasks();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }, []);

  const detailTask = React.useMemo(
    () => data.tasks.find((t) => t.id === detailTaskId) ?? null,
    [data.tasks, detailTaskId]
  );

  const timerTask = React.useMemo(
    () => data.tasks.find((t) => t.id === timerTaskId) ?? null,
    [data.tasks, timerTaskId]
  );

  const draggingTask = React.useMemo(
    () => data.tasks.find((t) => t.id === activeDragId) ?? null,
    [data.tasks, activeDragId]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.tasks.filter((t) => {
      if (scopeTab === "MINE" && t.assigneeId !== data.currentUserId) return false;
      if (scopeTab === "OPEN" && t.status === TaskStatus.DONE) return false;
      if (scopeTab === "DONE" && t.status !== TaskStatus.DONE) return false;
      if (projectFilter !== "ALL" && t.projectId !== projectFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        (t.assigneeName ?? "").toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [data.tasks, data.currentUserId, scopeTab, projectFilter, priorityFilter, search]);

  const myCount = React.useMemo(
    () => data.tasks.filter((t) => t.assigneeId === data.currentUserId).length,
    [data.tasks, data.currentUserId]
  );
  const openCount = React.useMemo(
    () => data.tasks.filter((t) => t.status !== TaskStatus.DONE).length,
    [data.tasks]
  );
  const doneCount = data.tasks.length - openCount;

  const handleStatusChange = async (task: TaskDto, status: TaskStatus) => {
    if (task.status === status) return;
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) => (item.id === task.id ? { ...item, status } : item)),
    }));
    const res = await updateTaskStatus(task.id, status);
    if (!res.ok) {
      toast.error(res.error);
      await refresh();
      return;
    }
    toast.success(`Moved to ${status.replace(/_/g, " ").toLowerCase()}`);
    await refresh();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;
    const taskId = String(active.id);
    const targetStatus = String(over.id) as TaskStatus;
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;
    void handleStatusChange(task, targetStatus);
  };

  const handleStartTimer = (taskId: string) => {
    if (timerTaskId === taskId) return;
    setTimerTaskId(taskId);
    setTimerStartedAt(Date.now());
    toast.success("Timer started");
  };

  const handleStopAndLog = async () => {
    if (!timerTaskId || !timerStartedAt) return;
    setStoppingTimer(true);
    try {
      const minutes = Math.max(1, Math.round((Date.now() - timerStartedAt) / 60000));
      const res = await addTimeLog({
        taskId: timerTaskId,
        durationMinutes: minutes,
        description: "Tracked via live timer",
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Logged ${minutes}m to task`);
      setTimerTaskId(null);
      setTimerStartedAt(null);
      await refresh();
    } finally {
      setStoppingTimer(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const res = await deleteTask(deletingTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Task deleted");
      if (detailTaskId === deletingTarget.id) setDetailTaskId(null);
      if (timerTaskId === deletingTarget.id) {
        setTimerTaskId(null);
        setTimerStartedAt(null);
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
        icon={<ListTodo className="h-5 w-5" />}
        title="Tasks & Time Logs"
        description="Kanban workflow, sprint work items, and billable time tracking across projects."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex rounded-xl border border-border/60 p-0.5 bg-background/70">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "kanban" ? "secondary" : "ghost"}
                className="h-8 px-2.5 rounded-lg cursor-pointer"
                onClick={() => setViewMode("kanban")}
              >
                <LayoutGrid className="h-4 w-4 mr-1.5" />
                Kanban
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                className="h-8 px-2.5 rounded-lg cursor-pointer"
                onClick={() => setViewMode("table")}
              >
                <TableIcon className="h-4 w-4 mr-1.5" />
                Table
              </Button>
            </div>
            <Button
              type="button"
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
              disabled={data.projects.length === 0}
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              New Task
            </Button>
          </div>
        }
      />

      {/* Live Timer Banner (v1 signature) */}
      {timerTask && (
        <Card className="border-primary/40 bg-primary/5 shadow-sm">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="text-sm font-semibold truncate">
                Tracking: {timerTask.title}
              </span>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                ({timerTask.projectName})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-lg font-bold tabular-nums text-primary">
                {formatTimerClock(elapsedSec)}
              </span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={stoppingTimer}
                onClick={() => void handleStopAndLog()}
              >
                <Square className="h-3.5 w-3.5 mr-1.5" />
                {stoppingTimer ? "Logging..." : "Stop & Log"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs & Glassmorphic Filters */}
      <div className="space-y-3">
        <Tabs
          value={scopeTab}
          onValueChange={(v) => setScopeTab(v as "ALL" | "MINE" | "OPEN" | "DONE")}
        >
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[680px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap md:grid-cols-4">
              <TabsTrigger
                value="ALL"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Layers className="h-4 w-4" />
                All ({data.tasks.length})
              </TabsTrigger>
              <TabsTrigger
                value="MINE"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <User className="h-4 w-4" />
                My Tasks ({myCount})
              </TabsTrigger>
              <TabsTrigger
                value="OPEN"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <ListTodo className="h-4 w-4" />
                Open ({openCount})
              </TabsTrigger>
              <TabsTrigger
                value="DONE"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" />
                Done ({doneCount})
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task title, project, assignee, tag..."
              className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
            />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
          </div>
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-9 w-full sm:w-52 bg-background/60">
              <SelectValue placeholder="All Projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Projects</SelectItem>
              {data.projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-9 w-full sm:w-40 bg-background/60">
              <SelectValue placeholder="All Priorities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Priorities</SelectItem>
              <SelectItem value={TaskPriority.CRITICAL}>Critical</SelectItem>
              <SelectItem value={TaskPriority.HIGH}>High</SelectItem>
              <SelectItem value={TaskPriority.NORMAL}>Normal</SelectItem>
              <SelectItem value={TaskPriority.LOW}>Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Board / Table Views */}
      {data.projects.length === 0 ? (
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            Create a project first before adding tasks.
          </CardContent>
        </Card>
      ) : viewMode === "kanban" ? (
        <DndContext
          sensors={sensors}
          onDragStart={(e) => setActiveDragId(String(e.active.id))}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragId(null)}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {KANBAN_STATUSES.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={filtered.filter((t) => t.status === col.id)}
                timerTaskId={timerTaskId}
                onStartTimer={handleStartTimer}
                onOpenTask={(t) => setDetailTaskId(t.id)}
              />
            ))}
          </div>
          <DragOverlay>
            {draggingTask ? (
              <KanbanTaskCard
                task={draggingTask}
                dragging
                timerActive={timerTaskId === draggingTask.id}
                onStartTimer={() => {}}
                onClick={() => {}}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : filtered.length === 0 ? (
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            No tasks match the current filters.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="hidden md:block">
            <Card className="bg-card/75 border-primary/12 shadow-sm overflow-hidden">
              <CardHeader className="py-3.5 px-5 border-b border-border/40 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Tasks List ({filtered.length})
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  Click any task to inspect details &amp; log hours
                </span>
              </CardHeader>
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Task &amp; Project
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Assignee
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Status
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Priority
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Time Logged
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Due Date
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
                      onClick={() => setDetailTaskId(t.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="font-semibold text-sm text-foreground">{t.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {t.projectName}
                          {t.clientName ? ` • ${t.clientName}` : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {t.assigneeName ?? (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Select
                          value={t.status}
                          onValueChange={(v) => void handleStatusChange(t, v as TaskStatus)}
                        >
                          <SelectTrigger className="h-7 w-[140px] text-xs">
                            <SelectValue placeholder="Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={TaskStatus.TODO}>To Do</SelectItem>
                            <SelectItem value={TaskStatus.IN_PROGRESS}>In Progress</SelectItem>
                            <SelectItem value={TaskStatus.QA_TESTING}>QA Testing</SelectItem>
                            <SelectItem value={TaskStatus.CLIENT_REVIEW}>Client Review</SelectItem>
                            <SelectItem value={TaskStatus.DONE}>Done</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-xs", priorityClass(t.priority))}
                        >
                          {t.priority}
                        </Badge>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs font-mono"
                          onClick={() => setDetailTaskId(t.id)}
                        >
                          <Timer className="h-3.5 w-3.5 mr-1 text-primary" />
                          {formatSeconds(t.totalSeconds)}
                        </Button>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {t.dueDate ? formatDate(t.dueDate) : "—"}
                      </TableCell>
                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant={timerTaskId === t.id ? "default" : "ghost"}
                          size="sm"
                          className="h-7 px-2 text-xs mr-1"
                          onClick={() => handleStartTimer(t.id)}
                        >
                          <Play className="h-3 w-3 mr-1" />
                          {timerTaskId === t.id ? "Tracking" : "Track"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditing(t);
                            setSheetOpen(true);
                          }}
                          title="Edit task"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeletingTarget(t)}
                          title="Delete task"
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
                onClick={() => setDetailTaskId(t.id)}
                className="bg-card/75 border border-primary/12 shadow-sm overflow-hidden cursor-pointer"
              >
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm">{t.title}</div>
                      <div className="text-xs text-muted-foreground">{t.projectName}</div>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", priorityClass(t.priority))}
                    >
                      {t.priority}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/40">
                    <span>{t.assigneeName ?? "Unassigned"}</span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="h-3 w-3" />
                      {formatSeconds(t.totalSeconds)}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      variant={timerTaskId === t.id ? "default" : "outline"}
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleStartTimer(t.id)}
                    >
                      <Play className="h-3 w-3 mr-1" />
                      {timerTaskId === t.id ? "Tracking" : "Track"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        setEditing(t);
                        setSheetOpen(true);
                      }}
                    >
                      Edit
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

      <TaskFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        projects={data.projects}
        staffOptions={data.staffOptions}
        defaultProjectId={projectFilter !== "ALL" ? projectFilter : null}
        onSaved={() => void refresh()}
      />

      <TaskDetailDialog
        task={detailTask}
        open={detailTask !== null}
        onOpenChange={(open) => {
          if (!open) setDetailTaskId(null);
        }}
        currentUserId={data.currentUserId}
        isAdmin={data.isAdmin}
        onEdit={(t) => {
          setDetailTaskId(null);
          setEditing(t);
          setSheetOpen(true);
        }}
        onRequestDelete={(t) => setDeletingTarget(t)}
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
            <AlertDialogTitle>Delete Task?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove “{deletingTarget?.title}” and its logged time entries.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete Task"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KanbanColumn({
  column,
  tasks,
  timerTaskId,
  onStartTimer,
  onOpenTask,
}: {
  column: { id: TaskStatus; label: string; tone: string };
  tasks: TaskDto[];
  timerTaskId: string | null;
  onStartTimer: (id: string) => void;
  onOpenTask: (t: TaskDto) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl border border-primary/12 bg-card/70 cnit-glow-surface p-3 transition-all duration-200",
        isOver && "bg-accent/40 ring-2 ring-primary/40 shadow-inner"
      )}
    >
      <div className={cn("flex items-center justify-between border-l-4 pl-2 mb-3", column.tone)}>
        <div className="text-sm font-bold tracking-tight">{column.label}</div>
        <span className="text-[10px] font-bold bg-muted px-2 py-0.5 rounded-full">
          {tasks.length}
        </span>
      </div>
      <div className="space-y-2.5 min-h-[120px]">
        {tasks.map((t) => (
          <KanbanTaskCard
            key={t.id}
            task={t}
            timerActive={timerTaskId === t.id}
            onStartTimer={() => onStartTimer(t.id)}
            onClick={() => onOpenTask(t)}
          />
        ))}
        {tasks.length === 0 && (
          <div className="rounded-lg border border-dashed border-border/40 py-6 text-center text-[11px] text-muted-foreground">
            Drop tasks here
          </div>
        )}
      </div>
    </div>
  );
}

function KanbanTaskCard({
  task,
  dragging,
  timerActive,
  onStartTimer,
  onClick,
}: {
  task: TaskDto;
  dragging?: boolean;
  timerActive: boolean;
  onStartTimer: () => void;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });
  const style = transform
    ? { transform: `translate(${transform.x}px, ${transform.y}px)` }
    : undefined;
  const overdue =
    Boolean(task.dueDate) &&
    new Date(task.dueDate as string) < new Date() &&
    task.status !== TaskStatus.DONE;

  return (
    <Card
      ref={setNodeRef}
      style={style}
      onClick={onClick}
      className={cn(
        "cursor-pointer bg-card/75 border-primary/12 shadow-sm hover:shadow-md transition-all group active:scale-[0.98]",
        isDragging && "opacity-30 pointer-events-none",
        dragging && "rotate-2 shadow-elegant z-50"
      )}
    >
      <CardContent className="p-3 space-y-2.5">
        <div className="flex items-start gap-2">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing hover:bg-muted p-1 rounded transition-colors shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical className="h-3.5 w-3.5 text-muted-foreground/60 mt-0.5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm leading-snug group-hover:text-primary transition-colors line-clamp-2">
              {task.title}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5 font-medium truncate uppercase tracking-wider">
              {task.projectName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge
            variant="outline"
            className={cn("text-[9px] h-4 px-1.5 font-bold", priorityClass(task.priority))}
          >
            {task.priority}
          </Badge>
          {task.assigneeName && (
            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground font-medium truncate max-w-[120px]">
              <User className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{task.assigneeName}</span>
            </span>
          )}
          {task.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground font-medium"
            >
              <Tag className="h-2.5 w-2.5" />
              {tag}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between text-[10px] text-muted-foreground border-t border-border/40 pt-2">
          <span
            className={cn(
              "flex items-center gap-1 font-semibold",
              overdue ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {overdue ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <Calendar className="h-3 w-3 opacity-60" />
            )}
            {task.dueDate ? formatDate(task.dueDate) : formatSeconds(task.totalSeconds)}
          </span>
          <Button
            type="button"
            size="sm"
            variant={timerActive ? "default" : "ghost"}
            className="h-6 px-2 text-[10px] font-bold"
            onClick={(e) => {
              e.stopPropagation();
              onStartTimer();
            }}
          >
            <Play className="h-3 w-3 mr-1" />
            {timerActive ? "Tracking" : "Track"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
