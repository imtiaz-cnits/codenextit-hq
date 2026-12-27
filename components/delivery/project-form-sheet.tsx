"use client";

import * as React from "react";
import { ProjectCategory, ProjectStatus } from "@prisma/client";
import {
  Bold,
  Building2,
  Clock,
  Code2,
  CornerDownLeft,
  FileText,
  FolderKanban,
  FolderPlus,
  Italic,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/app/actions/clients";
import {
  createProject,
  updateProject,
  type ProjectDto,
} from "@/app/actions/projects";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  MERN: "MERN / Full-Stack JS",
  LARAVEL_PHP: "Laravel / PHP",
  WORDPRESS: "WordPress",
  UI_UX: "UI / UX Design",
  TECHNICAL_SEO: "Technical SEO",
  GEO: "GEO Optimization",
  AEO: "AEO Optimization",
  SCHEMA_AUDIT: "Schema Audit",
  OTHER: "Other / Custom",
};

const STATUS_META: Record<
  ProjectStatus,
  { label: string; dot: string; pill: string }
> = {
  PLANNING: {
    label: "Planning",
    dot: "bg-indigo-500",
    pill: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  ACTIVE: {
    label: "Active",
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  ON_HOLD: {
    label: "On Hold",
    dot: "bg-amber-500",
    pill: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  COMPLETED: {
    label: "Completed",
    dot: "bg-sky-500",
    pill: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  },
  CANCELLED: {
    label: "Cancelled",
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

const QUICK_TAGS: Array<{
  tag: string;
  keyword: string;
  category?: ProjectCategory;
}> = [
  { tag: "#ERP", keyword: "ERP" },
  { tag: "#Laravel", keyword: "Laravel", category: ProjectCategory.LARAVEL_PHP },
  { tag: "#WebPlatform", keyword: "Web Platform" },
  { tag: "#SchoolMGM", keyword: "School MGM" },
];

const STEPS = [
  { id: "identity", num: "01", label: "Details" },
  { id: "timeline", num: "02", label: "Timeline" },
  { id: "team", num: "03", label: "Team & Scope" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

const AVATAR_TINTS = [
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200",
];

function getAvatarTint(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TINTS.length;
  }
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDefaultDeadlineIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface StaffOptionItem {
  id: string;
  name: string;
  email: string;
  designation?: string | null;
  avatarUrl?: string | null;
}

interface ProjectFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ProjectDto | null;
  clients: Array<{ id: string; companyName: string }>;
  staffOptions: StaffOptionItem[];
  onSaved: () => void;
}

export function ProjectFormSheet(props: ProjectFormSheetProps) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && (
        <ProjectFormSheetContent
          key={props.editing?.id ?? "new"}
          {...props}
        />
      )}
    </Sheet>
  );
}

function ProjectFormSheetContent({
  onOpenChange,
  editing,
  clients,
  staffOptions,
  onSaved,
}: ProjectFormSheetProps) {
  const [name, setName] = React.useState(editing?.name ?? "");
  const [clientId, setClientId] = React.useState(editing?.clientId ?? "__NONE__");
  const [extraClients, setExtraClients] = React.useState<
    Array<{ id: string; companyName: string }>
  >([]);
  const localClients = React.useMemo(() => {
    const map = new Map<string, { id: string; companyName: string }>();
    for (const c of clients) map.set(c.id, c);
    for (const c of extraClients) map.set(c.id, c);
    return Array.from(map.values()).sort((a, b) =>
      a.companyName.localeCompare(b.companyName)
    );
  }, [clients, extraClients]);
  const [category, setCategory] = React.useState<ProjectCategory>(
    editing?.category ?? ProjectCategory.LARAVEL_PHP
  );
  const [status, setStatus] = React.useState<ProjectStatus>(
    editing?.status ?? ProjectStatus.ACTIVE
  );
  const [budget, setBudget] = React.useState(
    editing ? String(editing.budget) : "0"
  );
  const [currency, setCurrency] = React.useState(editing?.currency || "BDT");
  const [progress, setProgress] = React.useState(
    editing ? String(editing.progress) : "0"
  );
  const [deadline, setDeadline] = React.useState(editing?.deadline ?? "");
  const [description, setDescription] = React.useState(
    editing?.description ?? ""
  );
  const [teamMembers, setTeamMembers] = React.useState<string[]>(
    editing?.teamMembers ?? []
  );
  const [saving, setSaving] = React.useState(false);

  // Interactive UI controls
  const [activeStep, setActiveStep] = React.useState<StepId>("identity");
  const [memberSearch, setMemberSearch] = React.useState("");
  const [showAllMembers, setShowAllMembers] = React.useState(false);
  const [addingClient, setAddingClient] = React.useState(false);
  const [newClientCompany, setNewClientCompany] = React.useState("");
  const [newClientContact, setNewClientContact] = React.useState("");
  const [creatingClient, setCreatingClient] = React.useState(false);
  const [addingMember, setAddingMember] = React.useState(false);
  const [newMemberName, setNewMemberName] = React.useState("");
  const [attachedFiles, setAttachedFiles] = React.useState<
    Array<{ name: string; size: number }>
  >([]);

  const scrollBodyRef = React.useRef<HTMLDivElement | null>(null);
  const identityRef = React.useRef<HTMLDivElement | null>(null);
  const timelineRef = React.useRef<HTMLDivElement | null>(null);
  const teamRef = React.useRef<HTMLDivElement | null>(null);
  const descRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const progressNum = Math.min(100, Math.max(0, Number.parseInt(progress, 10) || 0));

  const scrollToStep = (step: StepId) => {
    setActiveStep(step);
    const target =
      step === "identity"
        ? identityRef.current
        : step === "timeline"
          ? timelineRef.current
          : teamRef.current;
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleBodyScroll = () => {
    const container = scrollBodyRef.current;
    if (!container) return;
    const scrollTop = container.scrollTop;
    const teamTop = (teamRef.current?.offsetTop ?? 9999) - 120;
    const timelineTop = (timelineRef.current?.offsetTop ?? 9999) - 120;
    if (scrollTop >= teamTop) {
      setActiveStep("team");
    } else if (scrollTop >= timelineTop) {
      setActiveStep("timeline");
    } else {
      setActiveStep("identity");
    }
  };

  const applyQuickTag = (keyword: string, mappedCategory?: ProjectCategory) => {
    if (mappedCategory) setCategory(mappedCategory);
    setName((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return keyword;
      if (trimmed.toLowerCase().includes(keyword.toLowerCase())) return prev;
      return `${trimmed} ${keyword}`;
    });
  };

  const toggleMember = (memberName: string, checked: boolean) => {
    setTeamMembers((prev) =>
      checked
        ? Array.from(new Set([...prev, memberName]))
        : prev.filter((m) => m !== memberName)
    );
  };

  const handleCreateQuickClient = async () => {
    const company = newClientCompany.trim();
    if (!company) {
      toast.error("Company name is required.");
      return;
    }
    setCreatingClient(true);
    try {
      const res = await createClient({
        name: newClientContact.trim() || company,
        companyName: company,
        currency: currency || "BDT",
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setExtraClients((prev) => [
        ...prev,
        { id: res.data.id, companyName: res.data.companyName },
      ]);
      setClientId(res.data.id);
      setAddingClient(false);
      setNewClientCompany("");
      setNewClientContact("");
      toast.success(`Client "${res.data.companyName}" created & selected.`);
    } finally {
      setCreatingClient(false);
    }
  };

  const handleAddCustomMember = () => {
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    setTeamMembers((prev) => Array.from(new Set([...prev, trimmed])));
    setNewMemberName("");
    setAddingMember(false);
    toast.success(`Added "${trimmed}" to project team.`);
  };

  const insertFormat = (kind: "bold" | "italic" | "link") => {
    const el = descRef.current;
    if (!el) return;
    const start = el.selectionStart ?? description.length;
    const end = el.selectionEnd ?? description.length;
    const selected = description.slice(start, end);
    let inserted = "";
    if (kind === "bold") {
      inserted = `**${selected || "bold text"}**`;
    } else if (kind === "italic") {
      inserted = `*${selected || "italic text"}*`;
    } else {
      inserted = `[${selected || "Link title"}](https://)`;
    }
    const next = description.slice(0, start) + inserted + description.slice(end);
    setDescription(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + inserted.length);
    });
  };

  const handleAttachFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const maxBytes = 50 * 1024 * 1024;
    const accepted: Array<{ name: string; size: number }> = [];
    for (const file of Array.from(fileList)) {
      if (file.size > maxBytes) {
        toast.error(`${file.name} exceeds 50MB limit.`);
        continue;
      }
      accepted.push({ name: file.name, size: file.size });
    }
    if (accepted.length > 0) {
      setAttachedFiles((prev) => [...prev, ...accepted]);
      toast.info("Attachment references added to Scope & Notes on save.");
    }
    e.target.value = "";
  };

  // Merge staffOptions with any custom member names currently assigned
  const allMemberEntries = React.useMemo<StaffOptionItem[]>(() => {
    const existingNames = new Set(staffOptions.map((s) => s.name));
    const extras: StaffOptionItem[] = teamMembers
      .filter((m) => !existingNames.has(m))
      .map((m) => ({
        id: `custom-${m}`,
        name: m,
        email: "",
        designation: "External",
        avatarUrl: null,
      }));
    return [...staffOptions, ...extras];
  }, [staffOptions, teamMembers]);

  const filteredMembers = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return allMemberEntries;
    return allMemberEntries.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.designation ?? "").toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }, [allMemberEntries, memberSearch]);

  const COLLAPSE_LIMIT = 10;
  const isSearchingMembers = memberSearch.trim().length > 0;
  const visibleMembers =
    isSearchingMembers || showAllMembers
      ? filteredMembers
      : filteredMembers.slice(0, COLLAPSE_LIMIT);
  const hiddenMembersCount = Math.max(0, filteredMembers.length - visibleMembers.length);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const attachmentNote =
        attachedFiles.length > 0
          ? `\n\nAttachments:\n${attachedFiles
              .map((f) => `- ${f.name} (${formatFileSize(f.size)})`)
              .join("\n")}`
          : "";
      const finalDescription = `${description.trim()}${attachmentNote}`.trim() || null;

      const payload = {
        clientId: clientId === "__NONE__" ? null : clientId,
        name: name.trim(),
        description: finalDescription,
        category,
        status,
        budget: Number.parseFloat(budget) || 0,
        currency,
        progress: progressNum,
        deadline: deadline || null,
        teamMembers,
      };
      const res = editing
        ? await updateProject({ ...payload, id: editing.id })
        : await createProject(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Project updated" : "Project created");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const activeStatusMeta = STATUS_META[status];

  return (
      <SheetContent
        data-custom-step-bar="true"
        className="flex flex-col h-full p-0 w-full sm:max-w-[660px]"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            const form = e.currentTarget.querySelector("form");
            form?.requestSubmit();
          }
        }}
      >
        {/* Clean White Header + 3-Step Indicator */}
        <div className="p-[10px] sm:p-4 shrink-0">
          <div className="flex items-start gap-3 pr-16 sm:pr-20">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100 text-[#564EE3] dark:bg-indigo-500/15 dark:border-indigo-500/25 dark:text-indigo-300 shadow-xs">
              <FolderPlus className="h-5 w-5" />
            </div>
            <SheetHeader className="space-y-0.5 min-w-0">
              <SheetTitle className="text-lg sm:text-[19px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                {editing ? "Edit Project" : "New Project"}
              </SheetTitle>
              <SheetDescription className="text-[12px] sm:text-[12.5px] text-slate-500 dark:text-slate-400 truncate">
                Configure client engagement details, delivery category, budget, and timeline.
              </SheetDescription>
            </SheetHeader>
          </div>

          {/* 3-Step Navigation Bar */}
          <div className="mt-3 flex items-center gap-1.5 sm:gap-2">
            {STEPS.map((step, idx) => {
              const isActive = activeStep === step.id;
              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    onClick={() => scrollToStep(step.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all whitespace-nowrap cursor-pointer",
                      isActive
                        ? "bg-[#564EE3] text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold font-mono",
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300"
                      )}
                    >
                      {step.num}
                    </span>
                    <span>{step.label}</span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <div className="flex-1 h-[2px] rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden min-w-4">
                      <div
                        className={cn(
                          "h-full rounded-full bg-[#564EE3] transition-all duration-300",
                          activeStep === "team" ||
                            (activeStep === "timeline" && idx === 0)
                            ? "w-full"
                            : activeStep === step.id
                              ? "w-1/2"
                              : "w-0"
                        )}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Card-Based Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div
            ref={scrollBodyRef}
            onScroll={handleBodyScroll}
            className="relative flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5"
          >
            {/* Card 1: PROJECT IDENTITY */}
            <div
              ref={identityRef}
              className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-[10px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-[10px] sm:space-y-3.5"
            >
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <FolderKanban className="h-3.5 w-3.5 text-[#564EE3]" />
                <span>Project Identity</span>
              </div>

              <div className="space-y-2">
                <Label htmlFor="proj-name">Project Name</Label>
                <Input
                  id="proj-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. CIS School ERP v2"
                  className="h-10"
                  required
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {QUICK_TAGS.map((item) => {
                    const isUsed = name
                      .toLowerCase()
                      .includes(item.keyword.toLowerCase());
                    return (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => applyQuickTag(item.keyword, item.category)}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                          isUsed
                            ? "border-indigo-300 bg-indigo-50 text-[#4941CC] dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-[#4941CC] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                        )}
                      >
                        {item.tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="proj-client">Client</Label>
                    <button
                      type="button"
                      onClick={() => setAddingClient((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#564EE3] hover:text-[#4338CA] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      New Client
                    </button>
                  </div>
                  <Select value={clientId} onValueChange={setClientId}>
                    <SelectTrigger id="proj-client" className="h-10">
                      <div className="flex items-center gap-2 min-w-0">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <SelectValue placeholder="Select client" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Internal / Unassigned</SelectItem>
                      {localClients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="proj-category">Category</Label>
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as ProjectCategory)}
                  >
                    <SelectTrigger id="proj-category" className="h-10">
                      <div className="flex items-center gap-2 min-w-0">
                        <Code2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <SelectValue placeholder="Select category" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(CATEGORY_LABELS) as ProjectCategory[]).map(
                        (key) => (
                          <SelectItem key={key} value={key}>
                            {CATEGORY_LABELS[key]}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {addingClient && (
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 dark:border-indigo-500/25 dark:bg-indigo-500/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#4941CC] dark:text-indigo-300">
                      Quick Add Client
                    </span>
                    <button
                      type="button"
                      onClick={() => setAddingClient(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Close quick client form"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      value={newClientCompany}
                      onChange={(e) => setNewClientCompany(e.target.value)}
                      placeholder="e.g. Acme Corporation"
                      className="h-9 text-xs"
                    />
                    <Input
                      value={newClientContact}
                      onChange={(e) => setNewClientContact(e.target.value)}
                      placeholder="e.g. John Doe"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleCreateQuickClient()}
                      disabled={creatingClient}
                      className="h-8 rounded-lg bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-3"
                    >
                      {creatingClient && (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      )}
                      Save & Select Client
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Card 2: TIMELINE & BUDGET */}
            <div
              ref={timelineRef}
              className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-[10px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-[10px] sm:space-y-3.5"
            >
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5 text-[#564EE3]" />
                <span>Timeline & Budget</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="proj-status">Status</Label>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as ProjectStatus)}
                  >
                    <SelectTrigger id="proj-status" className="h-10">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          activeStatusMeta.pill
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            activeStatusMeta.dot
                          )}
                        />
                        {activeStatusMeta.label}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STATUS_META) as ProjectStatus[]).map((key) => {
                        const meta = STATUS_META[key];
                        return (
                          <SelectItem key={key} value={key}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={cn("h-2 w-2 rounded-full", meta.dot)}
                              />
                              {meta.label}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label>Target Deadline</Label>
                    <button
                      type="button"
                      onClick={() =>
                        setDeadline(deadline ? "" : getDefaultDeadlineIso())
                      }
                      className="text-[11px] font-semibold text-[#564EE3] hover:text-[#4338CA] cursor-pointer"
                    >
                      {deadline ? "Clear" : "+ Set Date"}
                    </button>
                  </div>
                  <FlatDatePicker
                    date={deadline}
                    onChange={setDeadline}
                    placeholder="Select deadline"
                    className="h-10 rounded-xl border-[#e2e5f0] dark:border-white/12 bg-white dark:bg-white/[0.04]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="proj-budget">Budget & Currency</Label>
                  <div className="flex h-10 items-center overflow-hidden rounded-xl border border-[#e2e5f0] dark:border-white/12 bg-white dark:bg-white/[0.04] shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-all">
                    <Select value={currency} onValueChange={setCurrency}>
                      <SelectTrigger
                        data-borderless="true"
                        className="h-full w-[104px] shrink-0 rounded-none border-0 border-r border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] px-2.5 text-xs font-semibold shadow-none focus:ring-0"
                      >
                        <SelectValue placeholder="BDT" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BDT">BDT (৳)</SelectItem>
                        <SelectItem value="USD">USD ($)</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      id="proj-budget"
                      data-borderless="true"
                      type="number"
                      step="0.01"
                      min="0"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="e.g. 250000"
                      className="h-full flex-1 rounded-none border-0 bg-transparent px-3 shadow-none focus-visible:ring-0"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="proj-progress">Completion Progress</Label>
                    <span className="inline-flex items-center rounded-full bg-[#564EE3] px-2 py-0.5 text-[11px] font-bold font-mono text-white">
                      {progressNum}%
                    </span>
                  </div>
                  <div className="flex h-10 items-center gap-3 rounded-xl border border-[#e2e5f0] dark:border-white/12 bg-white dark:bg-white/[0.04] px-3">
                    <input
                      id="proj-progress"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={progressNum}
                      onChange={(e) => setProgress(e.target.value)}
                      className="w-full h-1.5 rounded-full cursor-pointer accent-[#564EE3]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: ASSIGNED TEAM MEMBERS */}
            <div
              ref={teamRef}
              className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-[10px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-[10px] sm:space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Users className="h-3.5 w-3.5 text-[#564EE3]" />
                  <span>Assigned Team Members</span>
                  <span className="text-slate-400 font-medium normal-case tracking-normal">
                    ({allMemberEntries.length} Total)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingMember((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#564EE3] hover:text-[#4338CA] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Add Member
                </button>
              </div>

              {addingMember && (
                <div className="flex items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 dark:border-indigo-500/25 dark:bg-indigo-500/10 p-2">
                  <Input
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomMember();
                      }
                    }}
                    placeholder="e.g. Tanvir Hasan"
                    className="h-9 flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddCustomMember}
                    className="h-9 rounded-lg bg-[#564EE3] hover:bg-[#4941CC] text-white text-xs px-3 shrink-0"
                  >
                    Add
                  </Button>
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search team members..."
                  className="h-10 pl-9 pr-8 text-sm"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => setMemberSearch("")}
                    aria-label="Clear team search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {visibleMembers.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No matching team members found.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visibleMembers.map((member) => {
                    const checked = teamMembers.includes(member.name);
                    return (
                      <label
                        key={member.id}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-all cursor-pointer min-w-0",
                          checked
                            ? "border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/40 dark:bg-indigo-500/12"
                            : "border-slate-200/80 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.02] hover:border-indigo-200 hover:bg-indigo-50/35"
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(c) =>
                            toggleMember(member.name, Boolean(c))
                          }
                          className="shrink-0 data-[state=checked]:bg-[#564EE3] data-[state=checked]:border-[#564EE3]"
                        />
                        <Avatar className="h-6.5 w-6.5 shrink-0 ring-1 ring-slate-200 dark:ring-white/15">
                          {member.avatarUrl && (
                            <AvatarImage
                              src={member.avatarUrl}
                              className="object-cover"
                            />
                          )}
                          <AvatarFallback
                            className={cn(
                              "text-[9.5px] font-bold",
                              getAvatarTint(member.name)
                            )}
                          >
                            {initials(member.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100 flex-1 min-w-0">
                          {member.name}
                        </span>
                        {member.designation && (
                          <span className="shrink-0 max-w-[82px] truncate rounded-md bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-300">
                            {member.designation}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {!isSearchingMembers && filteredMembers.length > COLLAPSE_LIMIT && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-slate-400">
                    {hiddenMembersCount > 0
                      ? `+${hiddenMembersCount} more`
                      : `Showing all ${filteredMembers.length} members`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllMembers((v) => !v)}
                    className="font-semibold text-[#564EE3] hover:text-[#4338CA] cursor-pointer"
                  >
                    {showAllMembers ? "Show less" : "View all"}
                  </button>
                </div>
              )}
            </div>

            {/* Card 4: SCOPE & NOTES */}
            <div className="rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-[10px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-[10px] sm:space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5 text-[#564EE3]" />
                  <span>Scope & Notes</span>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => insertFormat("bold")}
                    title="Bold"
                    aria-label="Bold"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("italic")}
                    title="Italic"
                    aria-label="Italic"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormat("link")}
                    title="Insert link"
                    aria-label="Insert link"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach file"
                    aria-label="Attach file"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <Textarea
                ref={descRef}
                id="proj-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Core deliverables, architecture stack, client milestones..."
                className="resize-y min-h-[84px]"
              />

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg"
                onChange={handleAttachFiles}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-full items-center gap-2 rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.03] px-3 text-xs text-slate-500 dark:text-slate-400 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-[#4941CC] transition-colors cursor-pointer"
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Attach scope briefs or docs — PDF, DOCX up to 50MB
                </span>
              </button>

              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {attachedFiles.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/70 dark:border-indigo-500/25 dark:bg-indigo-500/12 px-2 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-200"
                    >
                      <FileText className="h-3 w-3 shrink-0" />
                      <span className="max-w-[180px] truncate">{file.name}</span>
                      <span className="text-[10px] opacity-70">
                        ({formatFileSize(file.size)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedFiles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label={`Remove ${file.name}`}
                        className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sticky White Bottom Footer Bar */}
          <div className="p-[10px] sm:px-4 sm:py-3 shrink-0 flex items-center justify-between gap-2.5 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="h-10 rounded-xl border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 font-medium shadow-none cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl px-5 font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <span>
                    {editing ? "Save Project Changes" : "Create Project"}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-0.5 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-mono">
                    ⌘
                    <CornerDownLeft className="h-2.5 w-2.5" />
                  </span>
                </>
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
  );
}
