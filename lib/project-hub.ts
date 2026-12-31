import type {
  DailyTaskStatus,
  ProjectCategory,
  ProjectMessageType,
  ProjectStatus,
} from "@prisma/client";

export interface DailyTaskStatusMeta {
  label: string;
  dot: string;
  badge: string;
  softBg: string;
}

export const DAILY_TASK_STATUS_ORDER: DailyTaskStatus[] = [
  "PENDING",
  "IN_PROGRESS",
  "PROGRESS",
  "DONE",
  "SUCCESSFUL",
  "ON_HOLD",
];

export const DAILY_TASK_STATUS_META: Record<DailyTaskStatus, DailyTaskStatusMeta> = {
  PENDING: {
    label: "Pending",
    dot: "bg-slate-400",
    badge:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30",
    softBg: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  },
  IN_PROGRESS: {
    label: "In Progress",
    dot: "bg-indigo-500",
    badge:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    softBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
  },
  PROGRESS: {
    label: "Progress",
    dot: "bg-amber-500",
    badge:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    softBg: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  DONE: {
    label: "Done",
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    softBg: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  SUCCESSFUL: {
    label: "Successful",
    dot: "bg-teal-600",
    badge:
      "bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-500/20 dark:text-teal-200 dark:border-teal-500/40",
    softBg: "bg-teal-600/15 text-teal-800 dark:text-teal-200",
  },
  ON_HOLD: {
    label: "On Hold",
    dot: "bg-rose-500",
    badge:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    softBg: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

export function isDailyTaskCompleted(status: DailyTaskStatus): boolean {
  return status === "DONE" || status === "SUCCESSFUL";
}

export const QUICK_REACTIONS = ["👍", "✅", "🔥", "❤️", "👀", "🎉"] as const;

export const FULL_EMOJI_PICKER_LIST = [
  "👍", "👎", "✅", "❌", "🔥", "❤️", "💙", "💜",
  "👀", "🎉", "🚀", "👏", "🙌", "🤝", "💯", "⭐",
  "😊", "😄", "😁", "😂", "🤩", "😎", "🤔", "🙏",
  "⚡", "💡", "🛠️", "📌", "📎", "📝", "⏰", "🎯",
  "📦", "🐞", "🔧", "✨", "💪", "👌", "🫶", "🥳",
] as const;

export const PROJECT_CATEGORY_LABEL: Record<ProjectCategory, string> = {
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

export interface HubAttachmentDto {
  id: string;
  fileId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
  url: string;
}

export interface HubReactionGroupDto {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  users: string[];
}

export interface HubTaskSnapshotItem {
  id: string;
  title: string;
  taskDate: string; // YYYY-MM-DD
  status: DailyTaskStatus;
}

export interface HubTaskUpdateSnapshot {
  tasks: HubTaskSnapshotItem[];
  doneCount: number;
  totalCount: number;
  targetDate: string;
}

export interface HubReplyPreviewDto {
  id: string;
  senderName: string;
  type: ProjectMessageType;
  body: string | null;
  hasImage: boolean;
  firstImageUrl: string | null;
  attachmentCount: number;
  taskCount: number;
}

export interface HubMessageDto {
  id: string;
  projectId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  senderDesignation: string | null;
  type: ProjectMessageType;
  body: string | null;
  replyToId: string | null;
  replyPreview: HubReplyPreviewDto | null;
  forwardedFromId: string | null;
  forwardedFromProjectName: string | null;
  taskSummary: HubTaskUpdateSnapshot | null;
  attachments: HubAttachmentDto[];
  reactions: HubReactionGroupDto[];
  isEdited: boolean;
  editedAt: string | null;
  createdAt: string;
}

export interface HubDailyTaskDto {
  id: string;
  projectId: string;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeAvatar: string | null;
  taskDate: string; // YYYY-MM-DD
  title: string;
  description: string | null;
  status: DailyTaskStatus;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface HubStaffOptionDto {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  avatarUrl: string | null;
}

export interface HubProjectSummaryDto {
  id: string;
  name: string;
  clientName: string | null;
  category: ProjectCategory;
  status: ProjectStatus;
  budget: number;
  currency: string;
  progress: number;
  deadline: string | null;
  teamMembers: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HubForwardTargetDto {
  id: string;
  name: string;
  clientName: string | null;
}

export interface ProjectHubWorkspaceData {
  setupRequired: boolean;
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  project: HubProjectSummaryDto;
  staffOptions: HubStaffOptionDto[];
  messages: HubMessageDto[];
  dailyTasks: HubDailyTaskDto[];
  forwardTargets: HubForwardTargetDto[];
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function startOfLocalDayMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function formatDaysAgo(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const diffDays = Math.max(
    0,
    Math.round((startOfLocalDayMs(new Date()) - startOfLocalDayMs(date)) / 86400000)
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
}

export function formatShortDisplayDate(isoOrDateOnly: string): string {
  const normalized =
    isoOrDateOnly.length === 10 ? `${isoOrDateOnly}T00:00:00` : isoOrDateOnly;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoOrDateOnly;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatChatDateDivider(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const todayMs = startOfLocalDayMs(new Date());
  const msgMs = startOfLocalDayMs(d);
  const diffDays = Math.round((todayMs - msgMs) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatTaskDateGroupLabel(dateOnly: string): string {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yestIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;

  const nice = formatShortDisplayDate(dateOnly);
  if (dateOnly === todayIso) return `Today — ${nice}`;
  if (dateOnly === yestIso) return `Yesterday — ${nice}`;
  return nice;
}

export function formatChatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function isSingleBigEmoji(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Require at least one real Unicode emoji/pictograph and disallow any letter/number/script text
  if (!/\p{Extended_Pictographic}/u.test(trimmed)) {
    return false;
  }
  const stripped = trimmed.replace(
    /[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0e\ufe0f\s]/gu,
    ""
  );
  if (stripped.length > 0) return false;
  const emojiMatches = trimmed.match(/\p{Extended_Pictographic}/gu) ?? [];
  return emojiMatches.length >= 1 && emojiMatches.length <= 3;
}

export interface StoredTaskAttachment {
  fileId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
}

const TASK_ATT_PREFIX = "[[HUB_ATT:";
const TASK_ATT_SUFFIX = "]]";

export function encodeTaskAttachments(
  plainNote: string | null | undefined,
  attachments: StoredTaskAttachment[]
): string | null {
  const cleaned = (plainNote ?? "").trim();
  if (attachments.length === 0) return cleaned || null;
  const serialized = `${TASK_ATT_PREFIX}${JSON.stringify(attachments)}${TASK_ATT_SUFFIX}`;
  return cleaned ? `${cleaned}\n${serialized}` : serialized;
}

export function decodeTaskDescription(raw: string | null | undefined): {
  note: string | null;
  attachments: StoredTaskAttachment[];
} {
  if (!raw) return { note: null, attachments: [] };
  const start = raw.indexOf(TASK_ATT_PREFIX);
  if (start === -1) return { note: raw.trim() || null, attachments: [] };
  const end = raw.indexOf(TASK_ATT_SUFFIX, start + TASK_ATT_PREFIX.length);
  if (end === -1) return { note: raw.trim() || null, attachments: [] };

  const jsonStr = raw.slice(start + TASK_ATT_PREFIX.length, end);
  let attachments: StoredTaskAttachment[] = [];
  try {
    const parsed: unknown = JSON.parse(jsonStr);
    if (Array.isArray(parsed)) {
      attachments = parsed
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object" && !Array.isArray(item))
        )
        .filter(
          (item) =>
            typeof item.fileId === "string" &&
            typeof item.originalName === "string"
        )
        .map((item) => ({
          fileId: String(item.fileId),
          originalName: String(item.originalName),
          mimeType: typeof item.mimeType === "string" ? item.mimeType : "application/octet-stream",
          sizeBytes: typeof item.sizeBytes === "number" ? item.sizeBytes : 0,
          isImage: Boolean(item.isImage),
        }));
    }
  } catch {
    attachments = [];
  }

  const remaining = `${raw.slice(0, start)}${raw.slice(end + TASK_ATT_SUFFIX.length)}`.trim();
  return { note: remaining || null, attachments };
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface QuickChatProjectDto {
  id: string;
  name: string;
  clientName: string | null;
  status: ProjectStatus;
  unreadCount: number;
  remainingTasks: number;
  lastMessageText: string | null;
  lastMessageSender: string | null;
  lastMessageAt: string | null;
}
