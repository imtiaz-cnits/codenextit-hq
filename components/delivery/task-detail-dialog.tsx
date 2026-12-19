"use client";

import * as React from "react";
import { TaskPriority } from "@prisma/client";
import { Calendar, Clock, Edit, Plus, Tag, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { addTimeLog, deleteTimeLog, type TaskDto } from "@/app/actions/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TaskDetailDialogProps {
  task: TaskDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  isAdmin: boolean;
  onEdit?: (task: TaskDto) => void;
  onRequestDelete?: (task: TaskDto) => void;
  onUpdated: () => void;
}

function formatDurationSeconds(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function priorityTone(p: TaskPriority): string {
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

export function TaskDetailDialog({
  task,
  open,
  onOpenChange,
  currentUserId,
  isAdmin,
  onEdit,
  onRequestDelete,
  onUpdated,
}: TaskDetailDialogProps) {
  const [minutes, setMinutes] = React.useState("30");
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    setSubmitting(true);
    try {
      const res = await addTimeLog({
        taskId: task.id,
        durationMinutes: Number.parseInt(minutes, 10),
        description: note.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Time entry logged");
      setMinutes("30");
      setNote("");
      onUpdated();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    const res = await deleteTimeLog(logId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Time log removed");
    onUpdated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl p-5 rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-lg text-primary leading-snug">
                {task?.title}
              </DialogTitle>
              <DialogDescription className="text-xs uppercase font-semibold tracking-wider mt-1">
                {task?.projectName}
                {task?.clientName ? ` • ${task.clientName}` : ""}
              </DialogDescription>
            </div>
            {task && (onEdit || onRequestDelete) && (
              <div className="flex items-center gap-1 shrink-0">
                {onEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onEdit(task)}
                    title="Edit task"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                )}
                {onRequestDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => onRequestDelete(task)}
                    title="Delete task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            )}
          </div>
        </DialogHeader>

        {task && (
          <div className="space-y-3 pt-1">
            {/* v1 Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/50 bg-muted/20 p-3.5">
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Status
                </p>
                <Badge variant="outline" className="capitalize text-[11px]">
                  {task.status.replace(/_/g, " ").toLowerCase()}
                </Badge>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Priority
                </p>
                <Badge
                  variant="outline"
                  className={cn("text-[11px]", priorityTone(task.priority))}
                >
                  {task.priority}
                </Badge>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Assignee
                </p>
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" />
                  {task.assigneeName ?? "Unassigned"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Due Date &amp; Effort
                </p>
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {task.dueDate ? formatDate(task.dueDate) : "No due date"} ·{" "}
                  <span className="font-mono text-primary">
                    {formatDurationSeconds(task.totalSeconds)}
                  </span>
                </p>
              </div>
            </div>

            {task.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {task.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-[10px] h-5">
                    <Tag className="h-3 w-3 mr-1" />
                    {tag}
                  </Badge>
                ))}
              </div>
            )}

            {task.description && (
              <div className="space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                  Description
                </p>
                <div className="rounded-xl bg-muted/25 border border-border/50 p-3 text-xs whitespace-pre-wrap leading-relaxed text-foreground/90">
                  {task.description}
                </div>
              </div>
            )}

            {/* Add Time Log Form */}
            <form
              onSubmit={handleAddLog}
              className="rounded-xl border border-border/60 bg-card/50 p-3 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Log Work Time
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="tl-minutes" className="text-xs">
                    Minutes
                  </Label>
                  <Input
                    id="tl-minutes"
                    type="number"
                    min="1"
                    max="10000"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                    placeholder="e.g. 45"
                    className="h-8 text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="tl-note" className="text-xs">
                    Work Note
                  </Label>
                  <Input
                    id="tl-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Fixed API validation bug"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <Button type="submit" size="sm" className="w-full h-8 text-xs" disabled={submitting}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                {submitting ? "Logging..." : "Add Time Entry"}
              </Button>
            </form>

            {/* Time Log History */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                Time Logs ({task.timeLogs.length})
              </div>
              {task.timeLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center border border-dashed border-border/50 rounded-xl">
                  No time logged on this task yet.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {task.timeLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium">
                          {log.userName} •{" "}
                          <span className="font-mono font-semibold text-primary">
                            {formatDurationSeconds(log.durationSeconds)}
                          </span>
                        </div>
                        <div className="text-muted-foreground truncate">
                          {log.description || "Work logged"} • {formatDate(log.loggedAt)}
                        </div>
                      </div>
                      {(isAdmin || log.userId === currentUserId) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                          onClick={() => void handleDeleteLog(log.id)}
                          title="Remove time log"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
