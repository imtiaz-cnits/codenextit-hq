"use client";

import * as React from "react";
import type { DailyTaskStatus } from "@prisma/client";
import {
  CalendarDays,
  CheckCircle2,
  ListChecks,
  Loader2,
  Paperclip,
  Plus,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDailyTask,
  deleteDailyTask,
  sendTaskStatusReply,
  updateDailyTaskStatus,
} from "@/app/actions/project-hub";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { initials, toLocalDateString } from "@/lib/format";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import {
  DAILY_TASK_STATUS_META,
  DAILY_TASK_STATUS_ORDER,
  decodeTaskDescription,
  encodeTaskAttachments,
  formatFileSize,
  formatTaskDateGroupLabel,
  isDailyTaskCompleted,
  type HubDailyTaskDto,
  type HubMessageDto,
  type HubStaffOptionDto,
  type StoredTaskAttachment,
} from "@/lib/project-hub";
import { cn } from "@/lib/utils";

interface UploadedReplyFile {
  fileId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
}

interface HubTasksPanelProps {
  projectId: string;
  tasks: HubDailyTaskDto[];
  staffOptions: HubStaffOptionDto[];
  dateFilter: string;
  onDateFilterChange: (date: string) => void;
  setupRequired: boolean;
  highlightedTaskId: string | null;
  onTasksChange: React.Dispatch<React.SetStateAction<HubDailyTaskDto[]>>;
  onMessagePosted: (message: HubMessageDto) => void;
  onProjectProgressChange: (progress: number | null) => void;
}

export function HubTasksPanel({
  projectId,
  tasks,
  staffOptions,
  dateFilter,
  onDateFilterChange,
  setupRequired,
  highlightedTaskId,
  onTasksChange,
  onMessagePosted,
  onProjectProgressChange,
}: HubTasksPanelProps) {
  const todayIso = toLocalDateString();
  const [showAddForm, setShowAddForm] = React.useState(false);

  // Add task form (Short note removed; supports title + image/file upload/drag-drop!)
  const [newDate, setNewDate] = React.useState(todayIso);
  const [newTitle, setNewTitle] = React.useState("");
  const [newTaskFiles, setNewTaskFiles] = React.useState<UploadedReplyFile[]>([]);
  const [uploadingTaskFile, setUploadingTaskFile] = React.useState(false);
  const [taskDragActive, setTaskDragActive] = React.useState(false);
  const [newAssigneeId, setNewAssigneeId] = React.useState("__NONE__");
  const [newStatus, setNewStatus] = React.useState<DailyTaskStatus>("PENDING");
  const [adding, setAdding] = React.useState(false);
  const [lightboxImg, setLightboxImg] = React.useState<StoredTaskAttachment | null>(null);
  const newTaskFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Multi-select & Reply Update Modal
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [replyOpen, setReplyOpen] = React.useState(false);
  const [replyTaskIds, setReplyTaskIds] = React.useState<string[]>([]);
  const [replyStatus, setReplyStatus] = React.useState<DailyTaskStatus | "__KEEP__">("DONE");
  const [replyComment, setReplyComment] = React.useState("");
  const [replyFiles, setReplyFiles] = React.useState<UploadedReplyFile[]>([]);
  const [uploadingReplyFile, setUploadingReplyFile] = React.useState(false);
  const [sendingReply, setSendingReply] = React.useState(false);

  // Delete task confirmation
  const [deleteTarget, setDeleteTarget] = React.useState<HubDailyTaskDto | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const visibleTasks = React.useMemo(() => {
    if (!dateFilter) return tasks;
    return tasks.filter((t) => t.taskDate === dateFilter);
  }, [tasks, dateFilter]);

  const progressDate = dateFilter || todayIso;
  const progressDateTasks = React.useMemo(
    () => tasks.filter((t) => t.taskDate === progressDate),
    [tasks, progressDate]
  );
  const progressDone = progressDateTasks.filter((t) => isDailyTaskCompleted(t.status)).length;
  const progressTotal = progressDateTasks.length;
  const progressPct =
    progressTotal > 0 ? Math.round((progressDone / progressTotal) * 100) : 0;

  const grouped = React.useMemo(() => {
    const map = new Map<string, HubDailyTaskDto[]>();
    for (const t of visibleTasks) {
      const list = map.get(t.taskDate) ?? [];
      list.push(t);
      map.set(t.taskDate, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [visibleTasks]);

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)
    );
  };

  const openReplyModal = (ids: string[]) => {
    setReplyTaskIds(ids);
    const first = tasks.find((t) => t.id === ids[0]);
    setReplyStatus(first?.status === "DONE" ? "SUCCESSFUL" : "DONE");
    setReplyComment("");
    setReplyFiles([]);
    setReplyOpen(true);
  };

  const uploadNewTaskFiles = async (files: File[]) => {
    setUploadingTaskFile(true);
    try {
      for (const rawFile of files) {
        const isImg = rawFile.type.startsWith("image/");
        const maxRaw = isImg ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
        if (rawFile.size > maxRaw) {
          toast.error(
            isImg
              ? `${rawFile.name} exceeds 50 MB raw image limit.`
              : `${rawFile.name} exceeds 10 MB limit.`
          );
          continue;
        }
        const optimized = await optimizeImageForUpload(rawFile);
        const file = optimized.file;
        const fd = new FormData();
        fd.append("file", file);
        fd.append("scope", "PROJECT_ATTACHMENT");
        fd.append("entityId", projectId);
        const res = await fetch("/api/files/upload", {
          method: "POST",
          credentials: "include",
          body: fd,
        });
        const body = (await res.json()) as {
          id?: string;
          originalName?: string;
          mimeType?: string;
          sizeBytes?: number;
          error?: string;
        };
        if (!res.ok || !body.id) {
          toast.error(body.error ?? `Failed to upload ${file.name}`);
          continue;
        }
        if (optimized.wasOptimized) {
          toast.success(
            `Optimized: ${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.optimizedBytes)}`
          );
        }
        setNewTaskFiles((prev) => [
          ...prev,
          {
            fileId: body.id as string,
            originalName: body.originalName ?? file.name,
            mimeType: body.mimeType ?? file.type,
            sizeBytes: body.sizeBytes ?? file.size,
            previewUrl: file.type.startsWith("image/")
              ? URL.createObjectURL(file)
              : undefined,
          },
        ]);
      }
    } finally {
      setUploadingTaskFile(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (uploadingTaskFile) {
      toast.info("Please wait for file uploads to finish.");
      return;
    }
    setAdding(true);
    try {
      const encodedDesc = encodeTaskAttachments(
        null,
        newTaskFiles.map((f) => ({
          fileId: f.fileId,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          isImage: f.mimeType.startsWith("image/"),
        }))
      );
      const res = await createDailyTask({
        projectId,
        taskDate: newDate || dateFilter || todayIso,
        title: newTitle.trim(),
        description: encodedDesc,
        assigneeId: newAssigneeId === "__NONE__" ? null : newAssigneeId,
        status: newStatus,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onTasksChange((prev) => [res.data.task, ...prev]);
      onProjectProgressChange(res.data.projectProgress);
      setNewTitle("");
      setNewTaskFiles([]);
      setNewStatus("PENDING");
      setShowAddForm(false);
      toast.success("Daily task added.");
    } finally {
      setAdding(false);
    }
  };

  const handleStatusChange = async (task: HubDailyTaskDto, next: DailyTaskStatus) => {
    const prevTasks = tasks;
    onTasksChange((cur) =>
      cur.map((t) => (t.id === task.id ? { ...t, status: next } : t))
    );
    const res = await updateDailyTaskStatus({ taskId: task.id, status: next });
    if (!res.ok) {
      onTasksChange(prevTasks);
      toast.error(res.error);
      return;
    }
    onTasksChange((cur) =>
      cur.map((t) => (t.id === task.id ? res.data.task : t))
    );
    onProjectProgressChange(res.data.projectProgress);
  };

  const handleDeleteTask = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteDailyTask(deleteTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onTasksChange((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      onProjectProgressChange(res.data.projectProgress);
      setDeleteTarget(null);
      toast.success("Task removed.");
    } finally {
      setDeleting(false);
    }
  };

  const uploadReplyAttachments = async (files: File[]) => {
    setUploadingReplyFile(true);
    try {
      for (const rawFile of files) {
        const isImg = rawFile.type.startsWith("image/");
        const maxRaw = isImg ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
        if (rawFile.size > maxRaw) {
          toast.error(
            isImg
              ? `${rawFile.name} exceeds 50 MB raw image limit.`
              : `${rawFile.name} exceeds 10 MB limit.`
          );
          continue;
        }
        const optimized = await optimizeImageForUpload(rawFile);
        const file = optimized.file;
        const fd = new FormData();
        fd.append("file", file);
        fd.append("scope", "PROJECT_ATTACHMENT");
        fd.append("entityId", projectId);
        const res = await fetch("/api/files/upload", {
          method: "POST",
          credentials: "include",
          body: fd,
        });
        const body = (await res.json()) as {
          id?: string;
          originalName?: string;
          mimeType?: string;
          sizeBytes?: number;
          error?: string;
        };
        if (!res.ok || !body.id) {
          toast.error(body.error ?? `Failed to upload ${file.name}`);
          continue;
        }
        if (optimized.wasOptimized) {
          toast.success(
            `Optimized: ${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.optimizedBytes)}`
          );
        }
        setReplyFiles((prev) => [
          ...prev,
          {
            fileId: body.id as string,
            originalName: body.originalName ?? file.name,
            mimeType: body.mimeType ?? file.type,
            sizeBytes: body.sizeBytes ?? file.size,
            previewUrl: file.type.startsWith("image/")
              ? URL.createObjectURL(file)
              : undefined,
          },
        ]);
      }
    } finally {
      setUploadingReplyFile(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (replyTaskIds.length === 0) return;
    setSendingReply(true);
    try {
      const res = await sendTaskStatusReply({
        projectId,
        taskIds: replyTaskIds,
        newStatus: replyStatus === "__KEEP__" ? undefined : replyStatus,
        comment: replyComment.trim() || null,
        attachments: replyFiles.map((f) => ({
          fileId: f.fileId,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const updatedMap = new Map(res.data.updatedTasks.map((t) => [t.id, t]));
      onTasksChange((prev) => prev.map((t) => updatedMap.get(t.id) ?? t));
      onProjectProgressChange(res.data.projectProgress);
      onMessagePosted(res.data.message);
      setReplyOpen(false);
      setSelectedIds([]);
      toast.success("Task update posted to Project Hub chat.");
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 rounded-2xl border border-primary/14 bg-white dark:bg-[#19152E] shadow-sm overflow-hidden">
      {/* Header + Daily Progress Summary */}
      <div className="shrink-0 border-b border-slate-200/85 dark:border-white/10 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-[#564EE3] dark:text-indigo-300">
              <ListChecks className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold leading-tight">Daily Tasks</h2>
              <p className="text-[11px] text-muted-foreground">
                {progressDate === todayIso ? "Today's Progress" : progressDate}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={setupRequired}
            onClick={() => {
              if (!showAddForm && dateFilter) setNewDate(dateFilter);
              setShowAddForm((v) => !v);
            }}
            className="h-8 rounded-lg bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-3 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Task
          </Button>
        </div>

        {/* Daily Progress Bar */}
        <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50/55 dark:bg-indigo-500/10 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-700 dark:text-slate-200">
              {progressDate === todayIso ? "Today's Progress:" : "Selected Day:"}{" "}
              <span className="font-mono">
                {progressDone} / {progressTotal} Tasks Done
              </span>
            </span>
            <span className="rounded-full bg-[#564EE3] px-2 py-0.5 text-[10px] font-bold font-mono text-white">
              {progressPct}%
            </span>
          </div>
          <Progress value={progressPct} className="h-1.5" />
        </div>

        {/* Date Filters */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={dateFilter === "" ? "secondary" : "outline"}
            onClick={() => onDateFilterChange("")}
            className="h-9 rounded-xl text-xs px-3 shrink-0 cursor-pointer"
          >
            All
          </Button>
          <Button
            type="button"
            size="sm"
            variant={dateFilter === todayIso ? "secondary" : "outline"}
            onClick={() => onDateFilterChange(todayIso)}
            className="h-9 rounded-xl text-xs px-3 shrink-0 cursor-pointer"
          >
            Today
          </Button>
          <div className="flex-1 min-w-0">
            <FlatDatePicker
              date={dateFilter}
              onChange={onDateFilterChange}
              placeholder="Filter date"
              className="h-9 rounded-xl text-xs"
            />
          </div>
        </div>
      </div>

      {/* Scrollable Task Groups */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#F6F7FB] dark:bg-[#110E1F]">
        {/* Quick Add Form (Title + Image/File drag-drop only — Short Note removed!) */}
        {showAddForm && (
          <form
            onSubmit={handleAddTask}
            onDragOver={(e) => {
              e.preventDefault();
              setTaskDragActive(true);
            }}
            onDragLeave={() => setTaskDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setTaskDragActive(false);
              const files = Array.from(e.dataTransfer.files);
              if (files.length > 0) void uploadNewTaskFiles(files);
            }}
            className={cn(
              "rounded-2xl border bg-white dark:bg-[#19152E] p-3 space-y-2.5 shadow-xs transition-colors",
              taskDragActive
                ? "border-[#564EE3] ring-2 ring-indigo-500/20"
                : "border-indigo-200 dark:border-indigo-500/30"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#564EE3] dark:text-indigo-300">
                New Daily Task
              </span>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <Input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onPaste={(e) => {
                const imgs = Array.from(e.clipboardData.items)
                  .filter((item) => item.type.startsWith("image/"))
                  .map((item) => item.getAsFile())
                  .filter((f): f is File => Boolean(f));
                if (imgs.length > 0) {
                  e.preventDefault();
                  void uploadNewTaskFiles(imgs);
                }
              }}
              placeholder="Task title (or paste image with Ctrl+V)..."
              className="h-9 rounded-xl text-xs"
            />
            <input
              ref={newTaskFileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length > 0) void uploadNewTaskFiles(list);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploadingTaskFile}
              onClick={() => newTaskFileInputRef.current?.click()}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-white/[0.03] px-3 text-[11px] font-medium text-muted-foreground hover:border-[#564EE3] hover:text-[#4941CC] transition-colors cursor-pointer"
            >
              {uploadingTaskFile ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#564EE3]" />
              ) : (
                <Paperclip className="h-3.5 w-3.5" />
              )}
              <span>
                {uploadingTaskFile
                  ? "Optimizing & uploading..."
                  : "Drop or attach images / files (auto-optimized)"}
              </span>
            </button>
            {newTaskFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {newTaskFiles.map((tf) => (
                  <span
                    key={tf.fileId}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 dark:border-indigo-500/30 dark:bg-indigo-500/15 px-2 py-1 text-[10.5px] font-medium"
                  >
                    {tf.previewUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={tf.previewUrl}
                        alt={tf.originalName}
                        className="h-5 w-5 rounded object-cover"
                      />
                    )}
                    <span className="max-w-[120px] truncate">{tf.originalName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewTaskFiles((prev) =>
                          prev.filter((x) => x.fileId !== tf.fileId)
                        )
                      }
                      className="hover:text-rose-500 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <FlatDatePicker
                date={newDate}
                onChange={setNewDate}
                placeholder="Task date"
                className="h-9 rounded-xl text-xs"
              />
              <Select
                value={newStatus}
                onValueChange={(v) => setNewStatus(v as DailyTaskStatus)}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAILY_TASK_STATUS_ORDER.map((st) => (
                    <SelectItem key={st} value={st} className="text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            DAILY_TASK_STATUS_META[st].dot
                          )}
                        />
                        {DAILY_TASK_STATUS_META[st].label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Select value={newAssigneeId} onValueChange={setNewAssigneeId}>
                <SelectTrigger className="h-9 rounded-xl text-xs flex-1">
                  <SelectValue placeholder="Assignee (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">Unassigned</SelectItem>
                  {staffOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="submit"
                disabled={adding}
                className="h-9 rounded-xl bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-4 shrink-0 cursor-pointer"
              >
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save"}
              </Button>
            </div>
          </form>
        )}

        {grouped.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.02] p-8 text-center">
            <CalendarDays className="h-7 w-7 mx-auto text-muted-foreground mb-2" />
            <p className="text-xs font-semibold text-foreground">
              No daily tasks yet
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              Click &ldquo;Add Task&rdquo; to track daily deliverables and share status updates in chat.
            </p>
          </div>
        ) : (
          grouped.map(([dateKey, dayTasks]) => {
            const doneDay = dayTasks.filter((t) => isDailyTaskCompleted(t.status)).length;
            return (
              <div key={dateKey} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {formatTaskDateGroupLabel(dateKey)}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono h-5 px-1.5">
                    {doneDay}/{dayTasks.length} Done
                  </Badge>
                </div>

                {dayTasks.map((task) => {
                  const meta = DAILY_TASK_STATUS_META[task.status];
                  const isSelected = selectedIds.includes(task.id);
                  const isHighlighted = highlightedTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "rounded-2xl border bg-white dark:bg-[#19152E] p-3 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all",
                        isSelected
                          ? "border-indigo-400 ring-2 ring-indigo-500/15"
                          : "border-slate-200/85 dark:border-white/10",
                        isHighlighted && "ring-4 ring-amber-400/70"
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(c) => toggleSelect(task.id, Boolean(c))}
                          className="mt-0.5 shrink-0 data-[state=checked]:bg-[#564EE3] data-[state=checked]:border-[#564EE3]"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p
                            className={cn(
                              "text-xs font-semibold leading-snug break-words",
                              isDailyTaskCompleted(task.status) &&
                                "text-emerald-700 dark:text-emerald-300"
                            )}
                          >
                            {task.title}
                          </p>
                          {(() => {
                            const decoded = decodeTaskDescription(task.description);
                            const imgAtts = decoded.attachments.filter((a) => a.isImage);
                            const docAtts = decoded.attachments.filter((a) => !a.isImage);
                            return (
                              <>
                                {decoded.note && (
                                  <p className="text-[11px] text-muted-foreground line-clamp-2">
                                    {decoded.note}
                                  </p>
                                )}
                                {imgAtts.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {imgAtts.map((img) => (
                                      <button
                                        key={img.fileId}
                                        type="button"
                                        onClick={() => setLightboxImg(img)}
                                        className="overflow-hidden rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer hover:ring-2 hover:ring-indigo-400"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={`/api/files/${img.fileId}`}
                                          alt={img.originalName}
                                          className="h-12 w-12 object-cover"
                                        />
                                      </button>
                                    ))}
                                  </div>
                                )}
                                {docAtts.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {docAtts.map((doc) => (
                                      <a
                                        key={doc.fileId}
                                        href={`/api/files/${doc.fileId}?download=1`}
                                        download={doc.originalName}
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[#4941CC] dark:text-indigo-300 hover:underline max-w-full"
                                      >
                                        <Paperclip className="h-2.5 w-2.5 shrink-0" />
                                        <span className="truncate max-w-[140px]">
                                          {doc.originalName}
                                        </span>
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          className="text-slate-400 hover:text-rose-500 p-0.5 shrink-0 cursor-pointer"
                          title="Delete task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                        <Select
                          value={task.status}
                          onValueChange={(v) =>
                            void handleStatusChange(task, v as DailyTaskStatus)
                          }
                        >
                          <SelectTrigger
                            className={cn(
                              "h-7 w-auto min-w-[126px] rounded-full border px-2.5 text-[11px] font-semibold shadow-none",
                              meta.badge
                            )}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {task.status === "SUCCESSFUL" ? (
                                <CheckCircle2 className="h-3 w-3 text-teal-600" />
                              ) : (
                                <span
                                  className={cn("h-1.5 w-1.5 rounded-full", meta.dot)}
                                />
                              )}
                              {meta.label}
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {DAILY_TASK_STATUS_ORDER.map((st) => {
                              const stMeta = DAILY_TASK_STATUS_META[st];
                              return (
                                <SelectItem key={st} value={st} className="text-xs">
                                  <span className="inline-flex items-center gap-2">
                                    {st === "SUCCESSFUL" ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                                    ) : (
                                      <span
                                        className={cn(
                                          "h-2 w-2 rounded-full",
                                          stMeta.dot
                                        )}
                                      />
                                    )}
                                    {stMeta.label}
                                  </span>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>

                        <div className="flex items-center gap-1.5">
                          {task.assigneeName && (
                            <Avatar
                              className="h-6 w-6 ring-1 ring-border"
                              title={task.assigneeName}
                            >
                              {task.assigneeAvatar && (
                                <AvatarImage src={task.assigneeAvatar} />
                              )}
                              <AvatarFallback className="text-[9px] font-bold bg-indigo-50 text-[#4941CC]">
                                {initials(task.assigneeName)}
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openReplyModal([task.id])}
                            className="h-7 rounded-full px-2.5 text-[10.5px] font-semibold border-indigo-200 text-[#4941CC] hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300 dark:hover:bg-indigo-500/15 cursor-pointer"
                          >
                            <Reply className="h-3 w-3 mr-1" />
                            Reply Update
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* Multi-Select Reply Bar */}
      {selectedIds.length > 0 && (
        <div className="shrink-0 border-t border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/90 dark:bg-indigo-500/15 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#4941CC] dark:text-indigo-200">
            {selectedIds.length} task{selectedIds.length > 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds([])}
              className="h-8 text-xs cursor-pointer"
            >
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => openReplyModal(selectedIds)}
              className="h-8 rounded-xl bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-3 cursor-pointer"
            >
              <Send className="h-3 w-3 mr-1.5" />
              Post Update
            </Button>
          </div>
        </div>
      )}

      {/* Task Status Reply Modal */}
      <Dialog open={replyOpen} onOpenChange={setReplyOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Reply className="h-4 w-4 text-[#564EE3]" />
              Reply Task Update to Chat
            </DialogTitle>
            <DialogDescription>
              Update status for {replyTaskIds.length} selected task
              {replyTaskIds.length > 1 ? "s" : ""} and post an interactive status card directly in Project Hub chat.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSendReply} className="space-y-3 pt-1">
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-2.5 space-y-1 max-h-28 overflow-y-auto">
              {replyTaskIds.map((id) => {
                const t = tasks.find((x) => x.id === id);
                if (!t) return null;
                return (
                  <p key={id} className="text-xs font-medium truncate">
                    • {t.title}
                  </p>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label>Update Status To</Label>
              <Select
                value={replyStatus}
                onValueChange={(v) => setReplyStatus(v as DailyTaskStatus | "__KEEP__")}
              >
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__KEEP__">Keep current status</SelectItem>
                  {DAILY_TASK_STATUS_ORDER.map((st) => (
                    <SelectItem key={st} value={st}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            DAILY_TASK_STATUS_META[st].dot
                          )}
                        />
                        {DAILY_TASK_STATUS_META[st].label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-reply-comment">Comment (Optional)</Label>
              <Textarea
                id="task-reply-comment"
                rows={3}
                value={replyComment}
                onChange={(e) => setReplyComment(e.target.value)}
                onPaste={(e) => {
                  const imgs = Array.from(e.clipboardData.items)
                    .filter((item) => item.type.startsWith("image/"))
                    .map((item) => item.getAsFile())
                    .filter((f): f is File => Boolean(f));
                  if (imgs.length > 0) {
                    e.preventDefault();
                    void uploadReplyAttachments(imgs);
                  }
                }}
                placeholder="e.g. Verified on staging, screenshot attached below..."
                className="rounded-xl text-sm"
              />
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.docx,.xlsx,.zip"
                className="hidden"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  if (list.length > 0) void uploadReplyAttachments(list);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingReplyFile}
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-9 rounded-xl border-dashed cursor-pointer text-xs"
              >
                {uploadingReplyFile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <Paperclip className="h-3.5 w-3.5 mr-1.5" />
                )}
                Attach Screenshot / Proof (Optional, Max 10 MB)
              </Button>
              {replyFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {replyFiles.map((rf) => (
                    <span
                      key={rf.fileId}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2 py-1 text-[11px] font-medium"
                    >
                      <span className="max-w-[150px] truncate">{rf.originalName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setReplyFiles((prev) =>
                            prev.filter((x) => x.fileId !== rf.fileId)
                          )
                        }
                        className="hover:text-rose-500 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReplyOpen(false)}
                disabled={sendingReply}
                className="h-10 rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={sendingReply || uploadingReplyFile}
                className="h-10 rounded-xl bg-[#564EE3] hover:bg-[#4941CC] text-white cursor-pointer"
              >
                {sendingReply ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Send className="h-4 w-4 mr-1.5" />
                )}
                Post to Chat
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Task Image Lightbox Popup */}
      <Dialog
        open={lightboxImg !== null}
        onOpenChange={(open) => {
          if (!open) setLightboxImg(null);
        }}
      >
        <DialogContent className="max-w-3xl bg-slate-950/95 border-white/15 text-white p-4">
          <DialogHeader className="sr-only">
            <DialogTitle>Task Attachment Preview</DialogTitle>
            <DialogDescription>Image preview</DialogDescription>
          </DialogHeader>
          {lightboxImg && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pr-8">
                <span className="text-xs truncate">{lightboxImg.originalName}</span>
                <a
                  href={`/api/files/${lightboxImg.fileId}?download=1`}
                  download={lightboxImg.originalName}
                  className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold"
                >
                  Download
                </a>
              </div>
              <div className="flex justify-center max-h-[75vh] overflow-hidden rounded-xl bg-black/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${lightboxImg.fileId}`}
                  alt={lightboxImg.originalName}
                  className="max-h-[75vh] w-auto object-contain"
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Task Confirmation */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Daily Task?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &ldquo;{deleteTarget?.title}&rdquo; from this project&apos;s daily tracker.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteTask()}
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
