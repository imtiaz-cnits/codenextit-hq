"use client";

import * as React from "react";
import Link from "next/link";
import { ProjectStatus } from "@prisma/client";
import {
  ArrowLeft,
  Clock,
  FileText,
  Image as ImageIcon,
  ListChecks,
  MessageSquare,
  Search,
  X,
} from "lucide-react";
import { syncProjectHubState } from "@/app/actions/project-hub";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatShortDisplayDate,
  isDailyTaskCompleted,
  type HubDailyTaskDto,
  type HubMessageDto,
  type ProjectHubWorkspaceData,
} from "@/lib/project-hub";
import { cn } from "@/lib/utils";
import { HubChatPanel, type HubMessageFilter } from "./hub-chat-panel";
import { HubTasksPanel } from "./hub-tasks-panel";

function statusLabel(status: ProjectStatus): string {
  return status.replace(/_/g, " ").toLowerCase();
}

const FILTER_OPTIONS: Array<{
  key: HubMessageFilter;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "all", label: "All Messages", icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { key: "images", label: "Images", icon: <ImageIcon className="h-3.5 w-3.5" /> },
  { key: "files", label: "Files", icon: <FileText className="h-3.5 w-3.5" /> },
  { key: "tasks", label: "Task Updates", icon: <ListChecks className="h-3.5 w-3.5" /> },
];

export function ProjectHubWorkspace({
  initialData,
}: {
  initialData: ProjectHubWorkspaceData;
}) {
  const [messages, setMessages] = React.useState<HubMessageDto[]>(initialData.messages);
  const [tasks, setTasks] = React.useState<HubDailyTaskDto[]>(initialData.dailyTasks);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [dateFilter, setDateFilter] = React.useState("");
  const [messageFilter, setMessageFilter] = React.useState<HubMessageFilter>("all");
  const [mobileTab, setMobileTab] = React.useState<"chat" | "tasks">("chat");
  const [highlightedTaskId, setHighlightedTaskId] = React.useState<string | null>(null);

  // Lightweight live polling so multiple users chatting in the same project see updates automatically
  React.useEffect(() => {
    const projectId = initialData.project.id;
    let active = true;
    const poll = async () => {
      if (!active || document.visibilityState !== "visible") return;
      const res = await syncProjectHubState(projectId);
      if (!active || !res.ok) return;
      setMessages(res.data.messages);
      setTasks(res.data.dailyTasks);
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [initialData.project.id]);

  const createdDisplay = formatShortDisplayDate(initialData.project.createdAt);
  const totalTasksCount = tasks.length;
  const doneTasksCount = tasks.filter((t) => isDailyTaskCompleted(t.status)).length;

  const handleJumpToTask = (taskId: string) => {
    setMobileTab("tasks");
    setHighlightedTaskId(taskId);
    window.setTimeout(() => {
      setHighlightedTaskId((cur) => (cur === taskId ? null : cur));
    }, 2000);
  };

  return (
    <div className="space-y-3 lg:space-y-3 lg:h-[calc(100dvh-96px)] lg:flex lg:flex-col lg:overflow-hidden">
      {/* Ultra-Compact Unified Smooth Indigo Hero Header */}
      <div className="cnit-hero-banner w-full shrink-0 relative overflow-hidden rounded-2xl border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-fuchsia-400/20 blur-3xl"
        />

        <div className="relative w-full flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3">
          {/* Line 1: Back + Desktop Title/Status/Date (hidden on mobile!) & mobile icon tabs on right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <Button
                asChild
                variant="outline"
                size="icon"
                aria-label="Back to Project Hub"
                title="Back to Project Hub"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl shrink-0 cursor-pointer"
              >
                <Link href="/projects" aria-label="Back to Project Hub">
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>

              <div className="hidden sm:block min-w-0 leading-tight">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="text-xl font-bold tracking-tight leading-tight text-white truncate">
                    {initialData.project.name}
                  </h1>
                  <Badge
                    variant="outline"
                    className="rounded-full capitalize text-[10.5px] font-semibold px-2.5 py-0.5 shrink-0"
                  >
                    {statusLabel(initialData.project.status)}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-white/85 mt-0.5">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>Created on {createdDisplay}</span>
                </div>
              </div>
            </div>

            {/* Mobile Line 1 Right: Compact Icon-Only Filter Tabs */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              {FILTER_OPTIONS.map((opt) => {
                const active = messageFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => {
                      setMessageFilter(opt.key);
                      setMobileTab("chat");
                    }}
                    className={cn(
                      "inline-flex items-center justify-center rounded-full border h-8 w-8 transition-all cursor-pointer shrink-0",
                      active ? "bg-secondary" : ""
                    )}
                  >
                    {opt.icon}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Right (flush right via lg:ml-auto!) / Mobile Line 2 (Search + Date in 1 compact row) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 lg:ml-auto lg:shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              {FILTER_OPTIONS.map((opt) => {
                const active = messageFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => {
                      setMessageFilter(opt.key);
                      setMobileTab("chat");
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-full border h-9 w-9 min-[1400px]:w-auto min-[1400px]:px-3 text-xs font-medium transition-all cursor-pointer shrink-0 whitespace-nowrap",
                      active ? "bg-secondary" : ""
                    )}
                  >
                    {opt.icon}
                    <span className="hidden min-[1400px]:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative flex-1 min-w-0 sm:flex-none sm:w-48 xl:w-48 min-[1400px]:w-52">
              <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4 !text-white z-10 pointer-events-none absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages, files, tasks..."
                className="relative z-0 h-8 sm:h-9 rounded-xl pl-8 sm:pl-9 pr-8 text-xs"
              />
              {searchQuery && <SearchClearButton onClick={() => setSearchQuery("")} />}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <div className="w-[126px] sm:w-[152px]">
                <FlatDatePicker
                  date={dateFilter}
                  onChange={setDateFilter}
                  placeholder="Filter by date"
                  className="h-8 sm:h-9 rounded-xl text-xs px-2 sm:px-2.5"
                />
              </div>
              {dateFilter && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setDateFilter("")}
                  title="Clear date filter"
                  aria-label="Clear date filter"
                  className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden overflow-x-auto pb-1 scrollbar-hide bg-transparent border-none">
        <Tabs
          value={mobileTab}
          onValueChange={(v) => setMobileTab(v as "chat" | "tasks")}
        >
          <TabsList className="grid w-full grid-cols-2 p-1 h-auto bg-white dark:bg-[#19152E] border border-primary/14 rounded-xl whitespace-nowrap shadow-xs">
            <TabsTrigger
              value="chat"
              className="gap-2 px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 data-[state=active]:bg-[#564EE3] data-[state=active]:text-white data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <MessageSquare className="h-4 w-4" />
              Chat ({messages.length})
            </TabsTrigger>
            <TabsTrigger
              value="tasks"
              className="gap-2 px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 data-[state=active]:bg-[#564EE3] data-[state=active]:text-white data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <ListChecks className="h-4 w-4" />
              Daily Tasks ({doneTasksCount}/{totalTasksCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Responsive Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch lg:flex-1 lg:min-h-0">
        <div
          className={cn(
            "lg:col-span-7 xl:col-span-8 h-[calc(100dvh-260px)] min-h-[480px] lg:h-full lg:min-h-0 lg:block",
            mobileTab === "chat" ? "block" : "hidden"
          )}
        >
          <HubChatPanel
            projectId={initialData.project.id}
            currentUserId={initialData.currentUserId}
            isAdmin={initialData.isAdmin}
            messages={messages}
            forwardTargets={initialData.forwardTargets}
            searchQuery={searchQuery}
            dateFilter={dateFilter}
            messageFilter={messageFilter}
            setupRequired={false}
            onMessagesChange={setMessages}
            onTaskCreated={(task) => {
              setTasks((prev) => [task, ...prev]);
            }}
            onJumpToTask={handleJumpToTask}
          />
        </div>

        <div
          className={cn(
            "lg:col-span-5 xl:col-span-4 h-[calc(100dvh-260px)] min-h-[480px] lg:h-full lg:min-h-0 lg:block",
            mobileTab === "tasks" ? "block" : "hidden"
          )}
        >
          <HubTasksPanel
            projectId={initialData.project.id}
            tasks={tasks}
            staffOptions={initialData.staffOptions}
            dateFilter={dateFilter}
            onDateFilterChange={setDateFilter}
            setupRequired={false}
            highlightedTaskId={highlightedTaskId}
            onTasksChange={setTasks}
            onMessagePosted={(newMsg) => {
              setMessages((prev) => [...prev, newMsg]);
              setMobileTab("chat");
            }}
            onProjectProgressChange={() => {}}
          />
        </div>
      </div>
    </div>
  );
}
