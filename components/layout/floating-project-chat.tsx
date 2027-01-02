"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  MessagesSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  getProjectHubWorkspace,
  listQuickChatProjects,
  syncProjectHubState,
} from "@/app/actions/project-hub";
import { HubChatPanel } from "@/components/delivery/hub/hub-chat-panel";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import { initials } from "@/lib/format";
import {
  formatChatTime,
  formatShortDisplayDate,
  toLocalDateKey,
  type HubMessageDto,
  type ProjectHubWorkspaceData,
  type QuickChatProjectDto,
} from "@/lib/project-hub";
import { cn } from "@/lib/utils";

function subscribeMobile(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(max-width: 639px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 639px)").matches;
}

function getServerMobileSnapshot() {
  return false;
}

function formatListTimestamp(iso: string | null): string {
  if (!iso) return "";
  const todayKey = toLocalDateKey(new Date());
  const msgKey = toLocalDateKey(iso);
  if (msgKey === todayKey) {
    return formatChatTime(iso);
  }
  return formatShortDisplayDate(iso);
}

export function FloatingProjectChat({
  hidden = false,
  allowed = true,
  onOpenChange,
}: {
  hidden?: boolean;
  allowed?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const isMobile = React.useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getServerMobileSnapshot
  );

  const [open, setOpen] = React.useState(false);
  const [projects, setProjects] = React.useState<QuickChatProjectDto[]>([]);
  const [totalUnread, setTotalUnread] = React.useState(0);
  const [listLoading, setListLoading] = React.useState(false);
  const [search, setSearch] = React.useState("");

  // Active project thread state
  const [activeProjectId, setActiveProjectId] = React.useState<string | null>(null);
  const [workspace, setWorkspace] = React.useState<ProjectHubWorkspaceData | null>(null);
  const [messages, setMessages] = React.useState<HubMessageDto[]>([]);
  const [threadLoading, setThreadLoading] = React.useState(false);
  const [threadError, setThreadError] = React.useState<string | null>(null);

  const loadList = React.useCallback(async (spin = false) => {
    if (!allowed) return;
    if (spin) setListLoading(true);
    try {
      const res = await listQuickChatProjects();
      if (res.ok) {
        setProjects(res.data.projects);
        setTotalUnread(res.data.totalUnread);
      }
    } finally {
      if (spin) setListLoading(false);
    }
  }, [allowed]);

  // Background poll for unread badge on the floating message button
  React.useEffect(() => {
    if (!allowed) return;
    const initId = window.setTimeout(() => {
      void loadList(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadList(false);
      }
    }, 30000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [allowed, loadList]);

  // Live poll inside an open project chat thread
  React.useEffect(() => {
    if (!open || !activeProjectId) return;
    let active = true;
    const id = window.setInterval(() => {
      if (!active || document.visibilityState !== "visible") return;
      void syncProjectHubState(activeProjectId).then((res) => {
        if (!active || !res.ok) return;
        setMessages(res.data.messages);
      });
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [open, activeProjectId]);

  React.useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const openProjectThread = async (projectId: string) => {
    setActiveProjectId(projectId);
    setThreadLoading(true);
    setThreadError(null);
    setWorkspace(null);
    setMessages([]);
    try {
      const res = await getProjectHubWorkspace(projectId);
      if (!res.ok) {
        setThreadError(res.error);
        return;
      }
      setWorkspace(res.data);
      setMessages(res.data.messages);
      // Optimistically clear unread badge for this project in list
      setProjects((prev) => {
        const target = prev.find((p) => p.id === projectId);
        if (target && target.unreadCount > 0) {
          setTotalUnread((u) => Math.max(0, u - target.unreadCount));
        }
        return prev.map((p) =>
          p.id === projectId ? { ...p, unreadCount: 0 } : p
        );
      });
    } finally {
      setThreadLoading(false);
    }
  };

  const handleBackToList = () => {
    setActiveProjectId(null);
    setWorkspace(null);
    setThreadError(null);
    void loadList(false);
  };

  const handleOpenMainHub = (projectId: string) => {
    setOpen(false);
    router.push(`/projects/${projectId}`);
  };

  const filteredProjects = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.clientName ?? "").toLowerCase().includes(q) ||
        (p.lastMessageText ?? "").toLowerCase().includes(q)
    );
  }, [projects, search]);

  if (!allowed || hidden) return null;

  const activeSummary = projects.find((p) => p.id === activeProjectId) ?? null;

  return (
    <>
      {/* Floating Messages Button (directly above Quick Action button) */}
      <div className="relative pointer-events-auto">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void loadList(false);
          }}
          aria-label={open ? "Close project chats" : "Open project chats"}
          aria-expanded={open}
          title={
            totalUnread > 0
              ? `Project Chats (${totalUnread} unread)`
              : "Project Chats"
          }
          className={cn(
            "relative flex h-12 w-12 items-center justify-center rounded-full shadow-xl ring-2 ring-primary/30 transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95",
            open
              ? "bg-slate-900 text-white shadow-slate-950/35"
              : "bg-gradient-to-br from-[#564EE3] to-[#7467EF] text-white shadow-primary/35"
          )}
        >
          {open ? (
            <X className="h-5 w-5" />
          ) : (
            <MessagesSquare className="h-5 w-5" />
          )}
          {!open && totalUnread > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow ring-2 ring-background">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </button>
      </div>

      {/* WhatsApp-Style Floating Project Chat Window */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {isMobile && (
              <div
                aria-hidden="true"
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[44] bg-black/25 backdrop-blur-[1px] print:hidden"
              />
            )}
            <div
              role="dialog"
              aria-label="Project Chats"
              className={cn(
                "fixed z-[45] flex flex-col rounded-2xl border-2 border-primary/30 bg-popover/98 backdrop-blur-xl shadow-xl shadow-primary/35 overflow-hidden animate-in fade-in-0 slide-in-from-bottom-3 duration-150 print:hidden",
                isMobile
                  ? "inset-x-2 top-16 bottom-3"
                  : "bottom-5 right-[84px] w-[400px] h-[540px] max-h-[calc(100dvh-96px)]"
              )}
            >
              {!activeProjectId ? (
                /* VIEW 1: WhatsApp-style Project List */
                <>
                  <div className="shrink-0 bg-gradient-to-r from-[#564EE3] to-[#6E63EE] px-4 py-3 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/18 border border-white/25">
                        <MessagesSquare className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold leading-tight truncate">
                            Project Chats
                          </h3>
                          {totalUnread > 0 && (
                            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none">
                              {totalUnread}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/80 leading-tight truncate">
                          {projects.length} project{projects.length === 1 ? "" : "s"} available
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void loadList(true)}
                        aria-label="Refresh project chats"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                      >
                        <RefreshCw
                          className={cn("h-4 w-4", listLoading && "animate-spin")}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Close project chats"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="shrink-0 p-2.5 border-b border-border/60 bg-background/80">
                    <div className="relative">
                      <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search projects or clients..."
                        className="h-9 rounded-xl pl-9 pr-9 text-xs bg-muted/40"
                      />
                      {search && <SearchClearButton onClick={() => setSearch("")} />}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/45">
                    {listLoading && projects.length === 0 ? (
                      <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        Loading chats...
                      </div>
                    ) : filteredProjects.length === 0 ? (
                      <div className="flex flex-col h-full items-center justify-center p-6 text-center gap-1.5">
                        <MessageSquare className="h-7 w-7 text-muted-foreground/50" />
                        <p className="text-xs font-semibold text-foreground">
                          No projects found
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Try a different search keyword.
                        </p>
                      </div>
                    ) : (
                      filteredProjects.map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => void openProjectThread(proj.id)}
                          className="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-primary/[0.05] transition-colors cursor-pointer"
                        >
                          <Avatar className="h-11 w-11 shrink-0 ring-1 ring-primary/20">
                            <AvatarFallback className="bg-indigo-100 text-[#4941CC] dark:bg-indigo-500/20 dark:text-indigo-200 text-xs font-bold">
                              {initials(proj.name)}
                            </AvatarFallback>
                          </Avatar>

                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-foreground truncate">
                                {proj.name}
                              </span>
                              <span
                                className={cn(
                                  "text-[10.5px] shrink-0 whitespace-nowrap",
                                  proj.unreadCount > 0
                                    ? "font-bold text-[#564EE3] dark:text-indigo-300"
                                    : "text-muted-foreground"
                                )}
                              >
                                {formatListTimestamp(proj.lastMessageAt)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs text-muted-foreground truncate">
                                {proj.lastMessageText
                                  ? `${proj.lastMessageSender ? `${proj.lastMessageSender.split(" ")[0]}: ` : ""}${proj.lastMessageText}`
                                  : proj.clientName || "No messages yet"}
                              </p>
                              <div className="flex items-center gap-1 shrink-0">
                                {proj.remainingTasks > 0 && (
                                  <span className="rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 px-1.5 py-0.5 text-[9.5px] font-bold leading-none">
                                    {proj.remainingTasks} left
                                  </span>
                                )}
                                {proj.unreadCount > 0 && (
                                  <span className="inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-[#564EE3] text-white text-[10px] font-bold font-mono leading-none">
                                    {proj.unreadCount > 99 ? "99+" : proj.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </>
              ) : (
                /* VIEW 2: Active Project Chat Thread (NO Right Task Panel!) */
                <>
                  <div className="shrink-0 bg-gradient-to-r from-[#564EE3] to-[#6E63EE] px-2.5 py-2.5 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={handleBackToList}
                        aria-label="Back to project list"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <Avatar className="h-8 w-8 shrink-0 ring-1 ring-white/30">
                        <AvatarFallback className="bg-white/20 text-white text-[10px] font-bold">
                          {initials(workspace?.project.name ?? activeSummary?.name ?? "P")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-tight truncate">
                          {workspace?.project.name ?? activeSummary?.name ?? "Project"}
                        </p>
                        <p className="text-[10.5px] text-white/80 leading-tight truncate">
                          {workspace?.project.clientName ??
                            activeSummary?.clientName ??
                            "Internal Engagement"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenMainHub(activeProjectId)}
                        title="Open full Project Hub page"
                        aria-label="Open full Project Hub page"
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/18 hover:bg-white/28 border border-white/25 px-2 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Open Hub</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Close project chats"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col">
                    {threadLoading ? (
                      <div className="flex-1 flex items-center justify-center gap-2 text-xs text-muted-foreground bg-[#F4F5FA] dark:bg-[#110E1F]">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        Loading messages...
                      </div>
                    ) : threadError || !workspace ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2 bg-[#F4F5FA] dark:bg-[#110E1F]">
                        <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {threadError ?? "Unable to load this project chat."}
                        </p>
                        <button
                          type="button"
                          onClick={handleBackToList}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Back to project list
                        </button>
                      </div>
                    ) : (
                      <HubChatPanel
                        projectId={workspace.project.id}
                        currentUserId={workspace.currentUserId}
                        isAdmin={workspace.isAdmin}
                        messages={messages}
                        forwardTargets={workspace.forwardTargets}
                        searchQuery=""
                        dateFilter=""
                        messageFilter="all"
                        setupRequired={false}
                        compact={true}
                        onMessagesChange={setMessages}
                        onTaskCreated={() => {
                          setProjects((prev) =>
                            prev.map((p) =>
                              p.id === workspace.project.id
                                ? { ...p, remainingTasks: p.remainingTasks + 1 }
                                : p
                            )
                          );
                        }}
                        onJumpToTask={() => handleOpenMainHub(workspace.project.id)}
                      />
                    )}
                  </div>
                </>
              )}
            </div>
          </>,
          document.body
        )}
    </>
  );
}
