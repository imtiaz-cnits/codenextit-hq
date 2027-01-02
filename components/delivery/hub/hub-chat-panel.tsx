"use client";

import * as React from "react";
import type { DailyTaskStatus } from "@prisma/client";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Forward,
  ListChecks,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDailyTask,
  deleteProjectMessage,
  editProjectMessage,
  forwardProjectMessage,
  sendProjectMessage,
  sendTaskStatusReply,
  toggleMessageReaction,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { initials, toLocalDateString } from "@/lib/format";
import { optimizeImageForUpload } from "@/lib/image-optimizer";
import {
  DAILY_TASK_STATUS_META,
  FULL_EMOJI_PICKER_LIST,
  QUICK_REACTIONS,
  encodeTaskAttachments,
  formatChatDateDivider,
  formatChatTime,
  formatFileSize,
  formatShortDisplayDate,
  isSingleBigEmoji,
  toLocalDateKey,
  type HubAttachmentDto,
  type HubDailyTaskDto,
  type HubForwardTargetDto,
  type HubMessageDto,
  type StoredTaskAttachment,
} from "@/lib/project-hub";
import { cn } from "@/lib/utils";

export type HubMessageFilter = "all" | "images" | "files" | "tasks";

interface PendingUploadFile {
  localId: string;
  fileId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
  uploading: boolean;
}

interface HubChatPanelProps {
  projectId: string;
  currentUserId: string;
  isAdmin: boolean;
  messages: HubMessageDto[];
  forwardTargets: HubForwardTargetDto[];
  searchQuery: string;
  dateFilter: string;
  messageFilter: HubMessageFilter;
  setupRequired: boolean;
  onMessagesChange: React.Dispatch<React.SetStateAction<HubMessageDto[]>>;
  onTaskCreated: (task: HubDailyTaskDto, progress: number | null) => void;
  onJumpToTask?: (taskId: string, taskDate: string) => void;
  compact?: boolean;
}

function getFileIcon(mime: string, name: string) {
  const lower = name.toLowerCase();
  if (mime.includes("zip") || lower.endsWith(".zip") || lower.endsWith(".rar")) {
    return <FileArchive className="h-5 w-5 text-amber-600" />;
  }
  if (mime.includes("sheet") || mime.includes("excel") || lower.endsWith(".xlsx") || lower.endsWith(".csv")) {
    return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
  }
  return <FileText className="h-5 w-5 text-indigo-600" />;
}

export function HubChatPanel({
  projectId,
  currentUserId,
  isAdmin,
  messages,
  forwardTargets,
  searchQuery,
  dateFilter,
  messageFilter,
  setupRequired,
  onMessagesChange,
  onTaskCreated,
  onJumpToTask,
  compact = false,
}: HubChatPanelProps) {
  const [composerText, setComposerText] = React.useState("");
  const [selectedMsgIds, setSelectedMsgIds] = React.useState<string[]>([]);
  const [mobileActionMsgId, setMobileActionMsgId] = React.useState<string | null>(null);
  const [convertingTask, setConvertingTask] = React.useState(false);
  const holdTimerRef = React.useRef<number | null>(null);
  const holdStartPosRef = React.useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = React.useRef<boolean>(false);
  const [replyTarget, setReplyTarget] = React.useState<HubMessageDto | null>(null);
  const [pendingFiles, setPendingFiles] = React.useState<PendingUploadFile[]>([]);
  const [sending, setSending] = React.useState(false);
  const [dragActive, setDragActive] = React.useState(false);
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);

  // Edit & Delete
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<HubMessageDto | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Forward modal
  const [forwardTarget, setForwardTarget] = React.useState<HubMessageDto | null>(null);
  const [forwardSearch, setForwardSearch] = React.useState("");
  const [forwardingId, setForwardingId] = React.useState<string | null>(null);

  // Lightbox
  const [lightboxItems, setLightboxItems] = React.useState<HubAttachmentDto[]>([]);
  const [lightboxCaption, setLightboxCaption] = React.useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = React.useState(0);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const chatScrollRef = React.useRef<HTMLDivElement | null>(null);
  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const prevCountRef = React.useRef<number>(messages.length);
  const initialScrolledProjectRef = React.useRef<string | null>(null);
  const userScrolledUpRef = React.useRef<boolean>(false);
  const pinUntilRef = React.useRef<number>(0);

  const pinScrollToBottom = React.useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  React.useEffect(() => {
    if (messages.length === 0) return;
    if (initialScrolledProjectRef.current !== projectId) {
      initialScrolledProjectRef.current = projectId;
      userScrolledUpRef.current = false;
      pinUntilRef.current = Date.now() + 1000;
      pinScrollToBottom();
      const raf = window.requestAnimationFrame(() => {
        pinScrollToBottom();
        scrollEndRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
      });
      const t1 = window.setTimeout(() => {
        if (!userScrolledUpRef.current) pinScrollToBottom();
      }, 140);
      const t2 = window.setTimeout(() => {
        if (!userScrolledUpRef.current) pinScrollToBottom();
      }, 420);
      prevCountRef.current = messages.length;
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
    if (messages.length > prevCountRef.current) {
      const last = messages[messages.length - 1];
      if (!userScrolledUpRef.current || last?.senderId === currentUserId) {
        const raf = window.requestAnimationFrame(() => {
          scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
        });
        prevCountRef.current = messages.length;
        return () => window.cancelAnimationFrame(raf);
      }
    }
    prevCountRef.current = messages.length;
  }, [messages, projectId, currentUserId, pinScrollToBottom]);

  const filteredMessages = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (dateFilter && toLocalDateKey(m.createdAt) !== dateFilter) {
        return false;
      }
      if (messageFilter === "images" && !m.attachments.some((a) => a.isImage)) {
        return false;
      }
      if (messageFilter === "files" && !m.attachments.some((a) => !a.isImage)) {
        return false;
      }
      if (messageFilter === "tasks" && m.type !== "TASK_UPDATE") {
        return false;
      }
      if (!q) return true;
      return (
        (m.body ?? "").toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.attachments.some((a) => a.originalName.toLowerCase().includes(q)) ||
        (m.taskSummary?.tasks.some((t) => t.title.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [messages, searchQuery, dateFilter, messageFilter]);

  React.useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  const toggleSelectMsg = (id: string) => {
    setSelectedMsgIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddTaskAction = async () => {
    if (convertingTask) return;

    // Case 1: Convert selected chat messages/images into a Daily Task in right panel
    if (selectedMsgIds.length > 0) {
      const chosen = messages.filter((m) => selectedMsgIds.includes(m.id));
      if (chosen.length === 0) {
        setSelectedMsgIds([]);
        return;
      }
      const textParts = chosen
        .map((m) => (m.body ?? "").trim())
        .filter((s) => s.length > 0);
      const rawTitle =
        textParts.length > 0
          ? textParts.join(" · ").slice(0, 240)
          : `Task from ${chosen.length} chat item(s)`;
      const mergedAttachments: StoredTaskAttachment[] = [];
      for (const m of chosen) {
        for (const a of m.attachments) {
          mergedAttachments.push({
            fileId: a.fileId,
            originalName: a.originalName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            isImage: a.isImage,
          });
        }
      }
      setConvertingTask(true);
      try {
        const res = await createDailyTask({
          projectId,
          taskDate: dateFilter || toLocalDateString(),
          title: rawTitle,
          description: encodeTaskAttachments(null, mergedAttachments),
          status: "PENDING",
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        onTaskCreated(res.data.task, res.data.projectProgress);
        setSelectedMsgIds([]);
        setMobileActionMsgId(null);
        toast.success("Selected messages added to Daily Tasks!");
      } finally {
        setConvertingTask(false);
      }
      return;
    }

    // Case 2: Convert current composer message (+ optional uploaded files/images) into a Task AND post it as a Task Update Card in chat
    const trimmed = composerText.trim();
    const readyUploads = pendingFiles.filter((f) => !f.uploading && f.fileId);
    if (pendingFiles.some((f) => f.uploading)) {
      toast.info("Please wait for uploads to finish.");
      return;
    }
    if (!trimmed && readyUploads.length === 0) {
      toast.info("Type a task title or press & hold messages to convert into a task.");
      textareaRef.current?.focus();
      return;
    }

    const taskTitle = (trimmed || readyUploads[0]?.originalName || "New Task").slice(0, 240);
    const taskAtts: StoredTaskAttachment[] = readyUploads.map((f) => ({
      fileId: f.fileId as string,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      isImage: f.mimeType.startsWith("image/"),
    }));

    setConvertingTask(true);
    try {
      const created = await createDailyTask({
        projectId,
        taskDate: dateFilter || toLocalDateString(),
        title: taskTitle,
        description: encodeTaskAttachments(null, taskAtts),
        status: "PENDING",
      });
      if (!created.ok) {
        toast.error(created.error);
        return;
      }
      const posted = await sendTaskStatusReply({
        projectId,
        taskIds: [created.data.task.id],
        newStatus: "PENDING",
        comment: trimmed && trimmed.length > 240 ? trimmed : null,
        replyToId: replyTarget?.id ?? null,
        attachments: readyUploads.map((f) => ({
          fileId: f.fileId as string,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
        })),
      });
      onTaskCreated(created.data.task, created.data.projectProgress);
      if (posted.ok) {
        onMessagesChange((prev) => [...prev, posted.data.message]);
      }
      setComposerText("");
      setPendingFiles((prev) => {
        for (const item of prev) {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        }
        return [];
      });
      setReplyTarget(null);
      toast.success("Task added & posted to chat!");
    } finally {
      setConvertingTask(false);
    }
  };

  const groupedByDate = React.useMemo(() => {
    const groups: Array<{ label: string; items: HubMessageDto[] }> = [];
    for (const msg of filteredMessages) {
      const label = formatChatDateDivider(msg.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(msg);
      } else {
        groups.push({ label, items: [msg] });
      }
    }
    return groups;
  }, [filteredMessages]);

  const uploadFiles = React.useCallback(
    async (files: File[]) => {
      if (setupRequired) {
        toast.error("Please restart the dev server after applying database tables.");
        return;
      }
      const valid = files.filter((f) => {
        const isImg = f.type.startsWith("image/");
        const maxRaw = isImg ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
        if (f.size > maxRaw) {
          toast.error(
            isImg
              ? `${f.name} exceeds 50 MB raw image limit.`
              : `${f.name} exceeds 10 MB limit.`
          );
          return false;
        }
        return true;
      });
      if (valid.length === 0) return;

      const placeholders: PendingUploadFile[] = valid.map((f) => ({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        originalName: f.name,
        mimeType: f.type || "application/octet-stream",
        sizeBytes: f.size,
        previewUrl: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined,
        uploading: true,
      }));
      setPendingFiles((prev) => [...prev, ...placeholders]);

      await Promise.all(
        valid.map(async (rawFile, idx) => {
          const localId = placeholders[idx].localId;
          try {
            const optimized = await optimizeImageForUpload(rawFile);
            const file = optimized.file;
            if (file.size > 10 * 1024 * 1024) {
              toast.error(`${file.name} is still larger than 10 MB after optimization.`);
              setPendingFiles((prev) => prev.filter((x) => x.localId !== localId));
              return;
            }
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
              setPendingFiles((prev) => prev.filter((x) => x.localId !== localId));
              return;
            }
            if (optimized.wasOptimized) {
              toast.success(
                `Optimized: ${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.optimizedBytes)}`
              );
            }
            setPendingFiles((prev) =>
              prev.map((x) =>
                x.localId === localId
                  ? {
                      ...x,
                      fileId: body.id,
                      originalName: body.originalName ?? file.name,
                      mimeType: body.mimeType ?? x.mimeType,
                      sizeBytes: body.sizeBytes ?? file.size,
                      uploading: false,
                    }
                  : x
              )
            );
          } catch {
            toast.error(`Failed to upload ${rawFile.name}`);
            setPendingFiles((prev) => prev.filter((x) => x.localId !== localId));
          }
        })
      );
    },
    [projectId, setupRequired]
  );

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void uploadFiles(imageFiles);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      void uploadFiles(dropped);
    }
  };

  const handleSend = async (explicitEmoji?: string) => {
    if (setupRequired) {
      toast.error("Please apply the Project Hub SQL script first.");
      return;
    }
    const text = explicitEmoji ?? composerText;
    const trimmed = text.trim();
    const readyUploads = pendingFiles.filter((f) => !f.uploading && f.fileId);
    if (pendingFiles.some((f) => f.uploading)) {
      toast.info("Please wait for uploads to finish.");
      return;
    }
    if (!trimmed && readyUploads.length === 0) return;

    const msgType = explicitEmoji
      ? "EMOJI_BIG"
      : readyUploads.length > 0
        ? "MEDIA"
        : isSingleBigEmoji(trimmed)
          ? "EMOJI_BIG"
          : "TEXT";

    setSending(true);
    try {
      const res = await sendProjectMessage({
        projectId,
        type: msgType,
        body: trimmed || null,
        replyToId: replyTarget?.id ?? null,
        attachments: explicitEmoji
          ? []
          : readyUploads.map((f) => ({
              fileId: f.fileId as string,
              originalName: f.originalName,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
            })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onMessagesChange((prev) => [...prev, res.data]);
      if (!explicitEmoji) {
        setComposerText("");
        setPendingFiles((prev) => {
          for (const item of prev) {
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
          }
          return [];
        });
      }
      setReplyTarget(null);
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    } finally {
      setSending(false);
    }
  };

  const scrollToMessage = (messageId: string) => {
    const el = document.getElementById(`hub-msg-${messageId}`);
    if (!el) {
      toast.info("Original message is not visible in the current filter.");
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(messageId);
    window.setTimeout(() => {
      setHighlightedId((cur) => (cur === messageId ? null : cur));
    }, 1800);
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const res = await toggleMessageReaction({ messageId, emoji });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onMessagesChange((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, reactions: res.data.reactions } : m
      )
    );
  };

  const handleSaveEdit = async () => {
    if (!editingId || !editingText.trim()) return;
    setSavingEdit(true);
    try {
      const res = await editProjectMessage({
        messageId: editingId,
        body: editingText.trim(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onMessagesChange((prev) =>
        prev.map((m) => (m.id === editingId ? res.data : m))
      );
      setEditingId(null);
      setEditingText("");
      toast.success("Message updated.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteProjectMessage(deleteTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onMessagesChange((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success("Message deleted.");
    } finally {
      setDeleting(false);
    }
  };

  const handleForward = async (targetProjectId: string) => {
    if (!forwardTarget) return;
    setForwardingId(targetProjectId);
    try {
      const res = await forwardProjectMessage({
        messageId: forwardTarget.id,
        targetProjectId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (targetProjectId === projectId) {
        onMessagesChange((prev) => [...prev, res.data]);
        toast.success("Message forwarded in this Project Hub.");
      } else {
        const tgt = forwardTargets.find((p) => p.id === targetProjectId);
        toast.success(`Forwarded to "${tgt?.name ?? "selected project"}".`);
      }
      setForwardTarget(null);
      setForwardSearch("");
    } finally {
      setForwardingId(null);
    }
  };

  const filteredForwardTargets = React.useMemo(() => {
    const q = forwardSearch.trim().toLowerCase();
    if (!q) return forwardTargets;
    return forwardTargets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.clientName ?? "").toLowerCase().includes(q)
    );
  }, [forwardTargets, forwardSearch]);

  const openLightbox = (
    images: HubAttachmentDto[],
    index: number,
    caption?: string | null
  ) => {
    setLightboxItems(images);
    setLightboxIdx(index);
    setLightboxCaption(caption ?? null);
  };

  return (
    <div
      className={cn(
        "relative flex flex-col h-full min-h-0 overflow-hidden",
        compact
          ? "bg-white dark:bg-[#19152E]"
          : "rounded-2xl border border-primary/14 bg-white dark:bg-[#19152E] shadow-sm"
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Overlay */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-indigo-600/12 backdrop-blur-[2px] border-2 border-dashed border-[#564EE3] rounded-2xl">
          <Upload className="h-9 w-9 text-[#564EE3] mb-2" />
          <p className="text-sm font-bold text-[#4941CC] dark:text-indigo-200">
            Drop images or files to share in chat
          </p>
        </div>
      )}

      {/* Scrollable Chat Stream */}
      <div
        ref={chatScrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (Date.now() < pinUntilRef.current) return;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          userScrolledUpRef.current = distFromBottom > 80;
        }}
        onClick={(e) => {
          if (mobileActionMsgId && e.target === e.currentTarget) {
            setMobileActionMsgId(null);
          }
        }}
        className={cn(
          "flex-1 overflow-y-auto bg-[#F4F5FA] dark:bg-[#110E1F]",
          compact ? "p-2.5 space-y-3" : "p-3 sm:p-4 space-y-4"
        )}
      >
        {groupedByDate.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center px-6 py-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-[#564EE3] dark:text-indigo-300 mb-3">
              <MessageSquare className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              {searchQuery || dateFilter || messageFilter !== "all"
                ? "No messages match your search/filter"
                : "Start the conversation"}
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Share updates, paste screenshots (Ctrl+V), upload PDFs/ZIPs, or post Daily Task status cards right here.
            </p>
          </div>
        ) : (
          groupedByDate.map((group) => (
            <div key={group.label} className="space-y-3">
              {/* Date Divider Pill */}
              <div className="sticky top-0 z-10 flex justify-center py-0.5">
                <span className="rounded-full border border-slate-200/90 dark:border-white/10 bg-white/95 dark:bg-[#1E1936]/95 px-3 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 shadow-xs backdrop-blur-xs">
                  {group.label}
                </span>
              </div>

              {group.items.map((msg) => {
                const isMine = msg.senderId === currentUserId;
                const canModify = isMine || isAdmin;
                const images = msg.attachments.filter((a) => a.isImage);
                const files = msg.attachments.filter((a) => !a.isImage);
                const isHighlighted = highlightedId === msg.id;
                const isSelected = selectedMsgIds.includes(msg.id);
                const selectionMode = selectedMsgIds.length > 0;

                return (
                  <div
                    key={msg.id}
                    id={`hub-msg-${msg.id}`}
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === "mouse") return;
                      if (selectionMode) return;
                      const target = e.target;
                      if (
                        target instanceof HTMLElement &&
                        target.closest("button,a,input,textarea")
                      ) {
                        return;
                      }
                      if (holdTimerRef.current !== null) {
                        window.clearTimeout(holdTimerRef.current);
                      }
                      holdStartPosRef.current = { x: e.clientX, y: e.clientY };
                      const msgId = msg.id;
                      holdTimerRef.current = window.setTimeout(() => {
                        suppressNextClickRef.current = true;
                        const isMobileView =
                          typeof window !== "undefined" &&
                          window.matchMedia("(max-width: 639px)").matches;
                        setSelectedMsgIds((prev) =>
                          prev.includes(msgId) ? prev : [...prev, msgId]
                        );
                        if (isMobileView) {
                          setMobileActionMsgId(msgId);
                        }
                        holdTimerRef.current = null;
                        holdStartPosRef.current = null;
                      }, 450);
                    }}
                    onPointerMove={(e) => {
                      const start = holdStartPosRef.current;
                      if (!start || holdTimerRef.current === null) return;
                      const dx = Math.abs(e.clientX - start.x);
                      const dy = Math.abs(e.clientY - start.y);
                      if (dx > 12 || dy > 12) {
                        window.clearTimeout(holdTimerRef.current);
                        holdTimerRef.current = null;
                        holdStartPosRef.current = null;
                      }
                    }}
                    onPointerUp={() => {
                      if (holdTimerRef.current !== null) {
                        window.clearTimeout(holdTimerRef.current);
                        holdTimerRef.current = null;
                      }
                      holdStartPosRef.current = null;
                    }}
                    onPointerCancel={() => {
                      if (holdTimerRef.current !== null) {
                        window.clearTimeout(holdTimerRef.current);
                        holdTimerRef.current = null;
                      }
                      holdStartPosRef.current = null;
                    }}
                    onClick={(e) => {
                      if (suppressNextClickRef.current) {
                        suppressNextClickRef.current = false;
                        return;
                      }
                      if (!selectionMode) {
                        if (mobileActionMsgId && mobileActionMsgId !== msg.id) {
                          setMobileActionMsgId(null);
                        }
                        return;
                      }
                      const target = e.target;
                      if (
                        target instanceof HTMLElement &&
                        target.closest("button,a,input,textarea") &&
                        !target.closest("[data-select-toggle='true']")
                      ) {
                        return;
                      }
                      if (mobileActionMsgId && mobileActionMsgId !== msg.id) {
                        setMobileActionMsgId(null);
                      }
                      toggleSelectMsg(msg.id);
                    }}
                    className={cn(
                      "group relative flex flex-col gap-1.5 transition-all rounded-2xl w-full min-w-0",
                      msg.reactions.length > 0 && "pb-3.5",
                      selectionMode && "cursor-pointer select-none",
                      isSelected && "bg-indigo-500/12 ring-2 ring-indigo-400/60 p-1.5"
                    )}
                  >
                    {/* Mobile Long-Press Action Bar — anchored inside full message width so it NEVER clips off the left/right edge! */}
                    {mobileActionMsgId === msg.id && (
                      <div
                        className={cn(
                          "sm:hidden flex w-full min-w-0",
                          isMine ? "justify-end" : "justify-start"
                        )}
                      >
                        <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto scrollbar-hide rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#231D42] px-1.5 py-0.5 shadow-md">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMobileActionMsgId(null);
                                void handleToggleReaction(msg.id, emoji);
                              }}
                              className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-sm hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                              title={`React ${emoji}`}
                            >
                              {emoji}
                            </button>
                          ))}
                          <Popover>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                                title="More reactions"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-64 p-2 rounded-2xl" side="top">
                              <div className="grid grid-cols-8 gap-1">
                                {FULL_EMOJI_PICKER_LIST.map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => {
                                      setMobileActionMsgId(null);
                                      void handleToggleReaction(msg.id, em);
                                    }}
                                    className="h-7 w-7 rounded-lg text-base hover:bg-muted cursor-pointer"
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                          <span className="h-3.5 w-px shrink-0 bg-border mx-0.5" />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMobileActionMsgId(null);
                              setReplyTarget(msg);
                            }}
                            className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                            title="Reply"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMobileActionMsgId(null);
                              setForwardTarget(msg);
                            }}
                            className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                            title="Forward"
                          >
                            <Forward className="h-3.5 w-3.5" />
                          </button>
                          {canModify && msg.type !== "TASK_UPDATE" && msg.type !== "EMOJI_BIG" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMobileActionMsgId(null);
                                setEditingId(msg.id);
                                setEditingText(msg.body ?? "");
                              }}
                              className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canModify && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMobileActionMsgId(null);
                                setDeleteTarget(msg);
                              }}
                              className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div
                      className={cn(
                        "flex items-end gap-2 w-full min-w-0",
                        isMine ? "justify-end" : "justify-start"
                      )}
                    >
                    {selectionMode && (
                      <button
                        type="button"
                        data-select-toggle="true"
                        aria-label={isSelected ? "Deselect message" : "Select message"}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectMsg(msg.id);
                        }}
                        className={cn(
                          "shrink-0 mb-2 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-all cursor-pointer",
                          isSelected
                            ? "bg-[#564EE3] border-[#564EE3] text-white scale-105"
                            : "bg-white border-slate-300 hover:border-[#564EE3] dark:bg-[#19152E] dark:border-white/30"
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </button>
                    )}

                    {!isMine && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            onClick={(e) => e.stopPropagation()}
                            className="shrink-0 cursor-pointer"
                            title={msg.senderName}
                          >
                            <Avatar className="h-7 w-7 ring-1 ring-border">
                              {msg.senderAvatar && (
                                <AvatarImage src={msg.senderAvatar} className="object-cover" />
                              )}
                              <AvatarFallback className="bg-indigo-100 text-[#4941CC] dark:bg-indigo-500/20 dark:text-indigo-200 text-[10px] font-bold">
                                {initials(msg.senderName)}
                              </AvatarFallback>
                            </Avatar>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-56 p-3 rounded-2xl" side="top" align="start">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-10 w-10 ring-1 ring-border shrink-0">
                              {msg.senderAvatar && (
                                <AvatarImage src={msg.senderAvatar} className="object-cover" />
                              )}
                              <AvatarFallback className="bg-indigo-100 text-[#4941CC] font-bold text-xs">
                                {initials(msg.senderName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{msg.senderName}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {msg.senderDesignation || "Team Member"}
                              </p>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}

                    <div
                      className={cn(
                        "relative flex flex-col gap-1",
                        compact ? "max-w-[85%]" : "max-w-[88%] sm:max-w-[76%]",
                        isMine ? "items-end" : "items-start"
                      )}
                    >
                      {/* Desktop Hover Quick Action Toolbar */}
                      {!selectionMode && (
                      <div
                        className={cn(
                          "hidden sm:flex sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 items-center gap-0.5 sm:absolute sm:-top-7 z-20 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#231D42] px-1 py-0.5 shadow-md transition-opacity",
                          isMine ? "sm:right-0" : "sm:left-0"
                        )}
                      >
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setMobileActionMsgId(null);
                              void handleToggleReaction(msg.id, emoji);
                            }}
                            className="h-6 w-6 inline-flex items-center justify-center rounded-full text-sm hover:bg-slate-100 dark:hover:bg-white/10 transition-transform hover:scale-125 cursor-pointer"
                            title={`React ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                        <Popover>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                              title="More reactions"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-64 p-2 rounded-2xl" side="top">
                            <div className="grid grid-cols-8 gap-1">
                              {FULL_EMOJI_PICKER_LIST.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => {
                                    setMobileActionMsgId(null);
                                    void handleToggleReaction(msg.id, em);
                                  }}
                                  className="h-7 w-7 rounded-lg text-base hover:bg-muted cursor-pointer"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                        <span className="h-3.5 w-px bg-border mx-0.5" />
                        <button
                          type="button"
                          onClick={() => {
                            setMobileActionMsgId(null);
                            setReplyTarget(msg);
                          }}
                          className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                          title="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileActionMsgId(null);
                            setForwardTarget(msg);
                          }}
                          className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                          title="Forward"
                        >
                          <Forward className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileActionMsgId(null);
                            setSelectedMsgIds((prev) =>
                              prev.includes(msg.id) ? prev : [...prev, msg.id]
                            );
                          }}
                          className="sm:hidden h-6 w-6 inline-flex items-center justify-center rounded-full text-[#564EE3] hover:bg-indigo-500/10 cursor-pointer"
                          title="Select / Add Task"
                        >
                          <ListChecks className="h-3.5 w-3.5" />
                        </button>
                        {canModify && msg.type !== "TASK_UPDATE" && msg.type !== "EMOJI_BIG" && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileActionMsgId(null);
                              setEditingId(msg.id);
                              setEditingText(msg.body ?? "");
                            }}
                            className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileActionMsgId(null);
                              setDeleteTarget(msg);
                            }}
                            className="h-6 w-6 inline-flex items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      )}

                      {/* Message Bubble */}
                      <div
                        className={cn(
                          "relative rounded-2xl px-3.5 py-2.5 text-sm shadow-xs border transition-all",
                          msg.type === "EMOJI_BIG"
                            ? "bg-transparent border-transparent shadow-none px-1 py-0"
                            : isMine
                              ? "bg-[#564EE3] text-white border-[#4F46DC] rounded-br-sm"
                              : "bg-white dark:bg-[#1E1936] text-foreground border-slate-200/85 dark:border-white/10 rounded-bl-sm",
                          msg.reactions.length > 0 &&
                            msg.type !== "EMOJI_BIG" &&
                            (msg.reactions.length > 1 ? "min-w-[116px]" : "min-w-[76px]"),
                          isHighlighted && "ring-4 ring-amber-400/70 scale-[1.01]"
                        )}
                      >
                        {/* Sender Name & Forwarded Tag */}
                        {!isMine && msg.type !== "EMOJI_BIG" && (
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[11px] font-bold text-[#564EE3] dark:text-indigo-300">
                              {msg.senderName}
                            </span>
                            {msg.senderDesignation && (
                              <span className="text-[9.5px] text-muted-foreground truncate max-w-[140px]">
                                • {msg.senderDesignation}
                              </span>
                            )}
                          </div>
                        )}

                        {msg.forwardedFromId && (
                          <div
                            className={cn(
                              "mb-1.5 inline-flex items-center gap-1 text-[10.5px] italic opacity-85",
                              isMine ? "text-indigo-100" : "text-muted-foreground"
                            )}
                          >
                            <Forward className="h-3 w-3" />
                            <span>
                              Forwarded
                              {msg.forwardedFromProjectName
                                ? ` from ${msg.forwardedFromProjectName}`
                                : ""}
                            </span>
                          </div>
                        )}

                        {/* Reply Quote Box (WhatsApp-style with thumbnail!) */}
                        {msg.replyPreview && (
                          <button
                            type="button"
                            onClick={() => scrollToMessage(msg.replyPreview!.id)}
                            className={cn(
                              "mb-2 w-full flex items-center justify-between gap-2 rounded-xl border-l-4 px-2.5 py-1.5 text-left text-[11px] transition-opacity hover:opacity-100 cursor-pointer",
                              isMine
                                ? "bg-white/14 border-white/80 text-white/95"
                                : "bg-indigo-50/75 dark:bg-indigo-500/12 border-[#564EE3] text-slate-700 dark:text-slate-200"
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold opacity-90 truncate">
                                {msg.replyPreview.senderName}
                              </div>
                              <div className="truncate opacity-80">
                                {msg.replyPreview.taskCount > 0
                                  ? `Task Update (${msg.replyPreview.taskCount} task${msg.replyPreview.taskCount > 1 ? "s" : ""})`
                                  : msg.replyPreview.body
                                    ? msg.replyPreview.body
                                    : msg.replyPreview.hasImage
                                      ? "📷 Photo"
                                      : `📎 ${msg.replyPreview.attachmentCount} file(s)`}
                              </div>
                            </div>
                            {msg.replyPreview.firstImageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={msg.replyPreview.firstImageUrl}
                                alt="Quoted photo"
                                className="h-9 w-9 shrink-0 rounded-md object-cover border border-black/10"
                              />
                            )}
                          </button>
                        )}

                        {/* Big Emoji Rendering */}
                        {msg.type === "EMOJI_BIG" && (
                          <div className="text-5xl leading-none select-none py-1">
                            {msg.body}
                          </div>
                        )}

                        {/* Interactive Task Update Card */}
                        {msg.type === "TASK_UPDATE" && msg.taskSummary && (
                          <div
                            className={cn(
                              "rounded-xl border p-2.5 space-y-2 mb-1.5 min-w-[230px] sm:min-w-[290px]",
                              isMine
                                ? "bg-white/12 border-white/25 text-white"
                                : "bg-indigo-50/55 dark:bg-indigo-500/10 border-indigo-200/80 dark:border-indigo-500/25 text-foreground"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                              <span className="inline-flex items-center gap-1.5">
                                <ListChecks className="h-3.5 w-3.5" />
                                Daily Task Update
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-mono",
                                  isMine
                                    ? "bg-white/20 text-white"
                                    : "bg-[#564EE3] text-white"
                                )}
                              >
                                {msg.taskSummary.doneCount}/{msg.taskSummary.totalCount} Done
                              </span>
                            </div>

                            <div className="space-y-1.5">
                              {msg.taskSummary.tasks.map((task) => {
                                const stMeta =
                                  DAILY_TASK_STATUS_META[task.status as DailyTaskStatus] ??
                                  DAILY_TASK_STATUS_META.PENDING;
                                return (
                                  <button
                                    key={task.id}
                                    type="button"
                                    onClick={() => onJumpToTask?.(task.id, task.taskDate)}
                                    className={cn(
                                      "w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                                      isMine
                                        ? "bg-white/10 hover:bg-white/20"
                                        : "bg-white dark:bg-[#19152E] border border-slate-200/80 dark:border-white/10 hover:border-indigo-300"
                                    )}
                                  >
                                    <div className="min-w-0">
                                      <p className="font-semibold truncate">{task.title}</p>
                                      {task.taskDate && (
                                        <p
                                          className={cn(
                                            "text-[10px]",
                                            isMine ? "text-indigo-100" : "text-muted-foreground"
                                          )}
                                        >
                                          {formatShortDisplayDate(task.taskDate)}
                                        </p>
                                      )}
                                    </div>
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0",
                                        isMine
                                          ? "bg-white text-slate-800 border-white/80"
                                          : stMeta.badge
                                      )}
                                    >
                                      {task.status === "SUCCESSFUL" ? (
                                        <CheckCircle2 className="h-3 w-3 text-teal-600" />
                                      ) : (
                                        <span className={cn("h-1.5 w-1.5 rounded-full", stMeta.dot)} />
                                      )}
                                      {stMeta.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Inline Edit Mode vs Text Body */}
                        {editingId === msg.id ? (
                          <div className="space-y-2 min-w-[220px]">
                            <Textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              rows={2}
                              placeholder="Edit your message..."
                              className="bg-white text-slate-900 dark:bg-[#110E1F] dark:text-white text-xs"
                            />
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingText("");
                                }}
                                className={cn("h-7 text-xs", isMine && "text-white hover:bg-white/15")}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={savingEdit}
                                onClick={() => void handleSaveEdit()}
                                className="h-7 text-xs bg-white text-[#4941CC] hover:bg-indigo-50"
                              >
                                {savingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3 mr-1" />}
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          msg.type !== "EMOJI_BIG" &&
                          msg.body && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.body}
                            </p>
                          )
                        )}

                        {/* Image Grid */}
                        {images.length > 0 && (
                          <div
                            className={cn(
                              "mt-2 grid gap-1.5",
                              images.length === 1 ? "grid-cols-1" : "grid-cols-2"
                            )}
                          >
                            {images.map((img, i) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() => openLightbox(images, i, msg.body)}
                                className="group/img relative overflow-hidden rounded-xl border border-black/10 bg-black/5 cursor-pointer"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.url}
                                  alt={img.originalName}
                                  onLoad={() => {
                                    if (!userScrolledUpRef.current && Date.now() < pinUntilRef.current + 1200) {
                                      pinScrollToBottom();
                                    }
                                  }}
                                  className={cn(
                                    "w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.03]",
                                    images.length === 1 ? "max-h-72" : "h-36"
                                  )}
                                />
                                <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[9.5px] font-medium text-white opacity-0 group-hover/img:opacity-100 transition-opacity">
                                  View
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* File Attachment Cards */}
                        {files.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {files.map((file) => (
                              <div
                                key={file.id}
                                className={cn(
                                  "flex items-center gap-2.5 rounded-xl border p-2 min-w-[210px]",
                                  isMine
                                    ? "bg-white/14 border-white/25"
                                    : "bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10"
                                )}
                              >
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-[#19152E] shadow-xs">
                                  {getFileIcon(file.mimeType, file.originalName)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate">
                                    {file.originalName}
                                  </p>
                                  <p
                                    className={cn(
                                      "text-[10px]",
                                      isMine ? "text-indigo-100" : "text-muted-foreground"
                                    )}
                                  >
                                    {formatFileSize(file.sizeBytes)}
                                  </p>
                                </div>
                                <a
                                  href={`${file.url}?download=1`}
                                  download={file.originalName}
                                  className={cn(
                                    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer",
                                    isMine
                                      ? "bg-white/20 text-white hover:bg-white/30"
                                      : "bg-indigo-50 text-[#564EE3] hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-200"
                                  )}
                                  title="Download file"
                                >
                                  <Download className="h-4 w-4" />
                                </a>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Timestamp + Edited */}
                        <div
                          className={cn(
                            "mt-1 flex items-center justify-end gap-1.5 text-[10px]",
                            msg.type === "EMOJI_BIG"
                              ? "text-muted-foreground"
                              : isMine
                                ? "text-indigo-100/90"
                                : "text-muted-foreground"
                          )}
                        >
                          {msg.isEdited && <span className="italic">Edited</span>}
                          <span>{formatChatTime(msg.createdAt)}</span>
                        </div>

                        {/* Floating Half-In / Half-Out Reaction Pills (bottom-left of bubble!) */}
                        {msg.reactions.length > 0 && (
                          <div className="absolute -bottom-3 left-2.5 z-10 flex flex-wrap items-center gap-1 w-max max-w-[240px]">
                            {msg.reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleReaction(msg.id, r.emoji);
                                }}
                                title={r.users.join(", ")}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium shadow-sm ring-2 ring-[#F4F5FA] dark:ring-[#110E1F] transition-transform hover:scale-110 cursor-pointer",
                                  r.reactedByMe
                                    ? "border-indigo-300 bg-indigo-50 text-[#4941CC] dark:border-indigo-500/40 dark:bg-[#2A2350] dark:text-indigo-200"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-[#231D42] dark:text-slate-200"
                                )}
                              >
                                <span className="leading-none">{r.emoji}</span>
                                <span className="font-mono text-[10px] font-bold leading-none">
                                  {r.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {isMine && (
                      <Avatar className="h-7 w-7 shrink-0 ring-1 ring-border">
                        {msg.senderAvatar && (
                          <AvatarImage src={msg.senderAvatar} className="object-cover" />
                        )}
                        <AvatarFallback className="bg-[#564EE3] text-white text-[10px] font-bold">
                          {initials(msg.senderName)}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Composer Area */}
      <div className="shrink-0 border-t border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-2.5 sm:p-3 space-y-2">
        {/* Multi-Select Messages -> Convert to Task Bar */}
        {selectedMsgIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/85 dark:bg-indigo-500/15 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs">
            <span className="font-semibold text-[#4941CC] dark:text-indigo-200 whitespace-nowrap truncate">
              {selectedMsgIds.length} selected
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelectedMsgIds([]);
                  setMobileActionMsgId(null);
                }}
                className="h-7 text-xs px-2 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={convertingTask}
                onClick={() => void handleAddTaskAction()}
                className="h-7 rounded-lg bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-2.5 sm:px-3 cursor-pointer whitespace-nowrap"
              >
                {convertingTask ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <ListChecks className="h-3.5 w-3.5 mr-1" />
                )}
                Add to Tasks
              </Button>
            </div>
          </div>
        )}

        {/* Reply Quote Preview (WhatsApp-style with thumbnail!) */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2.5 rounded-xl border-l-4 border-[#564EE3] bg-indigo-50/70 dark:bg-indigo-500/12 px-3 py-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {(() => {
                const firstImg = replyTarget.attachments.find((a) => a.isImage);
                return firstImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={firstImg.url}
                    alt={firstImg.originalName}
                    className="h-9 w-9 shrink-0 rounded-md object-cover border border-black/10"
                  />
                ) : null;
              })()}
              <div className="min-w-0">
                <p className="font-bold text-[#4941CC] dark:text-indigo-300 truncate">
                  Replying to {replyTarget.senderName}
                </p>
                <p className="truncate text-muted-foreground">
                  {replyTarget.type === "TASK_UPDATE"
                    ? "Daily Task Update card"
                    : replyTarget.body ||
                      (replyTarget.attachments.some((a) => a.isImage)
                        ? "📷 Photo"
                        : `📎 ${replyTarget.attachments.length} attachment(s)`)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="rounded-md p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Cancel reply"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Pending Uploads Preview */}
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pendingFiles.map((f) => (
              <div
                key={f.localId}
                className="relative flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1.5 text-xs"
              >
                {f.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={f.previewUrl}
                    alt={f.originalName}
                    className="h-8 w-8 rounded-md object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 text-indigo-600 shrink-0" />
                )}
                <div className="max-w-[140px]">
                  <p className="truncate font-medium">{f.originalName}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {f.uploading ? "Uploading..." : formatFileSize(f.sizeBytes)}
                  </p>
                </div>
                {f.uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#564EE3]" />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
                      setPendingFiles((prev) =>
                        prev.filter((x) => x.localId !== f.localId)
                      );
                    }}
                    className="rounded-md p-0.5 text-muted-foreground hover:text-rose-500 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Composer Controls Row */}
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) void uploadFiles(files);
              e.target.value = "";
            }}
          />

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={setupRequired}
              title="Attach images or files (Max 10 MB each)"
              aria-label="Attach images or files"
              className="inline-flex items-center justify-center bg-transparent border-0 p-0 text-muted-foreground hover:text-[#564EE3] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Paperclip className="h-[18px] w-[18px]" />
            </button>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={setupRequired}
                  title="Insert or send emoji reaction"
                  aria-label="Insert emoji"
                  className="inline-flex items-center justify-center bg-transparent border-0 p-0 text-muted-foreground hover:text-[#564EE3] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Smile className="h-[18px] w-[18px]" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3 rounded-2xl space-y-2" side="top" align="start">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                  Insert Emoji (Shift+Click sends big)
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {FULL_EMOJI_PICKER_LIST.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={(e) => {
                        if (e.shiftKey) {
                          void handleSend(em);
                        } else {
                          setComposerText((prev) => `${prev}${em}`);
                          textareaRef.current?.focus();
                        }
                      }}
                      className="h-8 w-8 rounded-lg text-lg hover:bg-muted transition-transform hover:scale-110 cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              disabled={setupRequired || convertingTask}
              onClick={() => void handleAddTaskAction()}
              title={
                selectedMsgIds.length > 0
                  ? "Convert selected messages to a Daily Task"
                  : "Add message as a Daily Task"
              }
              aria-label="Add Task"
              className={cn(
                "items-center justify-center bg-transparent border-0 p-0 disabled:opacity-50 transition-colors cursor-pointer",
                compact || selectedMsgIds.length > 0
                  ? "inline-flex"
                  : "hidden sm:inline-flex",
                selectedMsgIds.length > 0
                  ? "text-[#564EE3] dark:text-indigo-300"
                  : "text-muted-foreground hover:text-[#564EE3]"
              )}
            >
              {convertingTask ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" />
              ) : (
                <ListChecks className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>

          <Textarea
            ref={textareaRef}
            rows={1}
            value={composerText}
            disabled={setupRequired}
            onPaste={handlePaste}
            onChange={(e) => {
              setComposerText(e.target.value);
              const el = e.currentTarget;
              el.style.height = "40px";
              el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && replyTarget) {
                setReplyTarget(null);
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (textareaRef.current) {
                  textareaRef.current.style.height = "40px";
                }
                void handleSend();
              }
            }}
            placeholder="Type here..."
            className="min-h-[40px] max-h-28 resize-none overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden select-text rounded-xl border-slate-200 dark:border-white/12 py-2.5 leading-snug text-sm flex-1"
          />

          <Button
            type="button"
            disabled={
              setupRequired ||
              sending ||
              (!composerText.trim() && pendingFiles.length === 0)
            }
            onClick={() => {
              if (textareaRef.current) {
                textareaRef.current.style.height = "40px";
              }
              void handleSend();
            }}
            className={cn(
              "h-10 shrink-0 rounded-xl bg-[#564EE3] hover:bg-[#4941CC] text-white font-semibold cursor-pointer",
              compact ? "w-10 px-0" : "px-4"
            )}
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Forward Message Modal */}
      <Dialog
        open={forwardTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setForwardTarget(null);
            setForwardSearch("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Forward className="h-4 w-4 text-[#564EE3]" />
              Forward Message
            </DialogTitle>
            <DialogDescription>
              Choose a Project Hub (current or another project) to forward this message to.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={forwardSearch}
                onChange={(e) => setForwardSearch(e.target.value)}
                placeholder="Search projects..."
                className="h-10 pl-9 rounded-xl"
              />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {filteredForwardTargets.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  disabled={forwardingId !== null}
                  onClick={() => void handleForward(proj.id)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2.5 text-left hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{proj.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {proj.clientName ?? "Internal Engagement"}
                      {proj.id === projectId ? " • Current Hub" : ""}
                    </p>
                  </div>
                  {forwardingId === proj.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#564EE3] shrink-0" />
                  ) : (
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      Send
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Full-Screen Image Lightbox */}
      <Dialog
        open={lightboxItems.length > 0}
        onOpenChange={(open) => {
          if (!open) setLightboxItems([]);
        }}
      >
        <DialogContent className="max-w-4xl bg-slate-950/95 border-white/15 text-white p-4 sm:p-5">
          <DialogHeader className="sr-only">
            <DialogTitle>Image Preview</DialogTitle>
            <DialogDescription>Full-screen attachment preview</DialogDescription>
          </DialogHeader>
          {lightboxItems[lightboxIdx] && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pr-8 gap-2">
                <p className="text-xs font-medium truncate text-slate-200">
                  {lightboxItems[lightboxIdx].originalName} (
                  {lightboxIdx + 1}/{lightboxItems.length})
                </p>
                <a
                  href={`${lightboxItems[lightboxIdx].url}?download=1`}
                  download={lightboxItems[lightboxIdx].originalName}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </div>
              <div className="relative flex items-center justify-center min-h-[50vh] max-h-[75vh] overflow-hidden rounded-xl bg-black/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lightboxItems[lightboxIdx].url}
                  alt={lightboxItems[lightboxIdx].originalName}
                  className="max-h-[75vh] w-auto object-contain"
                />
                {lightboxItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx(
                          (i) => (i - 1 + lightboxItems.length) % lightboxItems.length
                        )
                      }
                      className="absolute left-3 h-10 w-10 rounded-full bg-black/60 hover:bg-black/80 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx((i) => (i + 1) % lightboxItems.length)
                      }
                      className="absolute right-3 h-10 w-10 rounded-full bg-black/60 hover:bg-black/80 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
              {lightboxCaption && (
                <p className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap text-center px-2">
                  {lightboxCaption}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Message?</AlertDialogTitle>
            <AlertDialogDescription>
              This message and its attachment references will be permanently removed from the Project Hub thread.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete Message"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
