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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initials } from "@/lib/format";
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
  const [projectProgress, setProjectProgress] = React.useState<number>(
    initialData.project.progress
  );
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
      setProjectProgress(res.data.projectProgress);
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [initialData.project.id]);

  const staffByName = React.useMemo(() => {
    const map = new Map<string, ProjectHubWorkspaceData["staffOptions"][number]>();
    for (const s of initialData.staffOptions) {
      map.set(s.name, s);
    }
    return map;
  }, [initialData.staffOptions]);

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
      {/* Unified Smooth Indigo Hero Header */}
      <div className="cnit-hero-banner shrink-0 relative overflow-hidden rounded-2xl border border-white/15 p-3.5 sm:p-4 space-y-2.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-fuchsia-400/20 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Icon-only Back button + Project Identity */}
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Button
              asChild
              variant="outline"
              size="icon"
              aria-label="Back to Project Hub"
              title="Back to Project Hub"
              className="h-9 w-9 rounded-xl shrink-0 cursor-pointer"
            >
              <Link href="/projects" aria-label="Back to Project Hub">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>

            <div className="min-w-0 space-y-0.5 sm:space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-white truncate">
                  {initialData.project.name}
                </h1>
                <Badge
                  variant="outline"
                  className="rounded-full capitalize text-[10.5px] font-semibold px-2.5 py-0.5"
                >
                  {statusLabel(initialData.project.status)}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-white/85">
                <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                <span className="sm:hidden">Created {createdDisplay}</span>
                <span className="hidden sm:inline">Created on {createdDisplay}</span>
              </div>
            </div>
          </div>

          {/* Right: Team Avatars + Progress Pill */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto shrink-0">
            <div className="w-full sm:w-auto sm:min-w-[170px] flex-1 lg:flex-none rounded-xl border border-white/25 bg-white/14 backdrop-blur-md px-3 py-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-white/90">
                <span>
                  Progress {totalTasksCount > 0 ? `(${doneTasksCount}/${totalTasksCount})` : ""}
                </span>
                <span className="font-mono font-bold text-white">{projectProgress}%</span>
              </div>
              <Progress value={projectProgress} className="h-1.5 w-full bg-white/25" />
            </div>

            {initialData.project.teamMembers.length > 0 && (
              <div className="flex items-center -space-x-2">
                {initialData.project.teamMembers.slice(0, 5).map((memberName) => {
                  const info = staffByName.get(memberName);
                  return (
                    <Avatar
                      key={memberName}
                      title={memberName}
                      className="h-8 w-8 ring-2 ring-[#5B51E3] shadow-xs"
                    >
                      {info?.avatarUrl && (
                        <AvatarImage src={info.avatarUrl} className="object-cover" />
                      )}
                      <AvatarFallback className="bg-white text-[#4941CC] text-[10px] font-bold">
                        {initials(memberName)}
                      </AvatarFallback>
                    </Avatar>
                  );
                })}
                {initialData.project.teamMembers.length > 5 && (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/20 border border-white/35 text-[10px] font-bold text-white ring-2 ring-[#5B51E3]">
                    +{initialData.project.teamMembers.length - 5}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quick Filter Tabs + Searchbar (right after Task Updates) + Far-Right Date Picker */}
        <div className="relative flex flex-col xl:flex-row xl:items-center gap-2.5 pt-2 border-t border-white/15">
          <div className="flex items-center gap-1.5 shrink-0">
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
                    "inline-flex items-center justify-center gap-1.5 rounded-full border h-9 w-9 sm:w-auto sm:px-3 text-xs font-medium transition-all cursor-pointer shrink-0",
                    active ? "bg-secondary" : ""
                  )}
                >
                  {opt.icon}
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-row items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 sm:flex-none sm:w-64 lg:w-72">
              <Search className="h-4 w-4 !text-white z-10 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages, files, tasks..."
                className="relative z-0 h-9 rounded-xl pl-9 pr-9 text-xs"
              />
              {searchQuery && <SearchClearButton onClick={() => setSearchQuery("")} />}
            </div>

            <div className="flex items-center gap-1.5 sm:ml-auto shrink-0">
              <div className="w-[132px] sm:w-[190px]">
                <FlatDatePicker
                  date={dateFilter}
                  onChange={setDateFilter}
                  placeholder="Filter by date"
                  className="h-9 rounded-xl text-xs px-2.5 sm:px-3"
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
                  className="h-9 w-9 rounded-xl shrink-0 cursor-pointer"
                >
                  <X className="h-4 w-4" />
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
            onTaskCreated={(task, progress) => {
              setTasks((prev) => [task, ...prev]);
              if (progress !== null) setProjectProgress(progress);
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
            onProjectProgressChange={(pct) => {
              if (pct !== null) setProjectProgress(pct);
            }}
          />
        </div>
      </div>
    </div>
  );
}
