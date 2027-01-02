"use server";

import { revalidatePath } from "next/cache";
import { Prisma, type DailyTaskStatus, type ProjectMessageType } from "@prisma/client";
import { z } from "zod";

const MESSAGE_TYPE_SCHEMA = z.enum(["TEXT", "MEDIA", "TASK_UPDATE", "EMOJI_BIG"]);
const DAILY_TASK_STATUS_VALUES = [
  "PENDING",
  "IN_PROGRESS",
  "PROGRESS",
  "DONE",
  "SUCCESSFUL",
  "ON_HOLD",
] as const;
const DAILY_TASK_STATUS_SCHEMA = z.enum(DAILY_TASK_STATUS_VALUES);
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
} from "@/lib/billing/helpers";
import {
  isDailyTaskCompleted,
  type HubAttachmentDto,
  type HubDailyTaskDto,
  type HubMessageDto,
  type HubReactionGroupDto,
  type HubReplyPreviewDto,
  type HubTaskSnapshotItem,
  type HubTaskUpdateSnapshot,
  type ProjectHubWorkspaceData,
  type QuickChatProjectDto,
} from "@/lib/project-hub";
import { prisma } from "@/lib/prisma";
import { canAccessProject, filterAccessibleProjects } from "@/lib/projects/access";
import { requireModule } from "@/lib/rbac";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

function isMissingTableError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return (
    code === "P2021" ||
    code === "P2022" ||
    msg.includes("doesn't exist") ||
    msg.includes("does not exist") ||
    msg.includes("Cannot read properties of undefined")
  );
}

function normalizeStringArray(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseTaskSummaryJson(
  raw: Prisma.JsonValue | null | undefined
): HubTaskUpdateSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tasks)) return null;
  const validStatuses = new Set<string>(DAILY_TASK_STATUS_VALUES);
  const tasks: HubTaskSnapshotItem[] = [];
  for (const item of obj.tasks) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const t = item as Record<string, unknown>;
    if (typeof t.id !== "string" || typeof t.title !== "string") continue;
    const st: DailyTaskStatus =
      typeof t.status === "string" && validStatuses.has(t.status)
        ? (t.status as DailyTaskStatus)
        : "PENDING";
    tasks.push({
      id: t.id,
      title: t.title,
      taskDate: typeof t.taskDate === "string" ? t.taskDate : "",
      status: st,
    });
  }
  if (tasks.length === 0) return null;
  return {
    tasks,
    doneCount: typeof obj.doneCount === "number" ? obj.doneCount : tasks.filter((t) => isDailyTaskCompleted(t.status)).length,
    totalCount: typeof obj.totalCount === "number" ? obj.totalCount : tasks.length,
    targetDate: typeof obj.targetDate === "string" ? obj.targetDate : tasks[0].taskDate,
  };
}

function buildReactionGroups(
  reactions: Array<{ emoji: string; userId: string; user: { name: string } }>,
  currentUserId: string
): HubReactionGroupDto[] {
  const map = new Map<string, HubReactionGroupDto>();
  for (const r of reactions) {
    const existing = map.get(r.emoji);
    if (existing) {
      existing.count += 1;
      existing.users.push(r.user.name);
      if (r.userId === currentUserId) existing.reactedByMe = true;
    } else {
      map.set(r.emoji, {
        emoji: r.emoji,
        count: 1,
        reactedByMe: r.userId === currentUserId,
        users: [r.user.name],
      });
    }
  }
  return Array.from(map.values());
}

const MESSAGE_INCLUDE = {
  sender: {
    select: {
      id: true,
      name: true,
      image: true,
      designation: true,
      employee: { select: { designation: true } },
    },
  },
  attachments: {
    orderBy: { createdAt: "asc" as const },
  },
  reactions: {
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "asc" as const },
  },
  replyTo: {
    select: {
      id: true,
      type: true,
      body: true,
      taskSummaryJson: true,
      sender: { select: { name: true } },
      attachments: { select: { fileId: true, isImage: true }, orderBy: { createdAt: "asc" as const } },
    },
  },
} satisfies Prisma.ProjectMessageInclude;

type MessageWithRelations = Prisma.ProjectMessageGetPayload<{
  include: typeof MESSAGE_INCLUDE;
}>;

function serializeMessage(
  m: MessageWithRelations,
  currentUserId: string
): HubMessageDto {
  const attachments: HubAttachmentDto[] = m.attachments.map((a) => ({
    id: a.id,
    fileId: a.fileId,
    originalName: a.originalName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    isImage: a.isImage,
    url: `/api/files/${a.fileId}`,
  }));

  let replyPreview: HubReplyPreviewDto | null = null;
  if (m.replyTo) {
    const snap = parseTaskSummaryJson(m.replyTo.taskSummaryJson);
    const firstImg = m.replyTo.attachments.find((a) => a.isImage);
    replyPreview = {
      id: m.replyTo.id,
      senderName: m.replyTo.sender.name,
      type: m.replyTo.type,
      body: m.replyTo.body,
      hasImage: Boolean(firstImg),
      firstImageUrl: firstImg ? `/api/files/${firstImg.fileId}` : null,
      attachmentCount: m.replyTo.attachments.length,
      taskCount: snap?.tasks.length ?? 0,
    };
  }

  return {
    id: m.id,
    projectId: m.projectId,
    senderId: m.senderId,
    senderName: m.sender.name,
    senderAvatar: m.sender.image ?? null,
    senderDesignation: m.sender.employee?.designation ?? m.sender.designation ?? null,
    type: m.type,
    body: m.body,
    replyToId: m.replyToId,
    replyPreview,
    forwardedFromId: m.forwardedFromId,
    forwardedFromProjectName: m.forwardedFromProjectName,
    taskSummary: parseTaskSummaryJson(m.taskSummaryJson),
    attachments,
    reactions: buildReactionGroups(m.reactions, currentUserId),
    isEdited: m.isEdited,
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  };
}

function serializeDailyTask(t: {
  id: string;
  projectId: string;
  assigneeId: string | null;
  taskDate: Date;
  title: string;
  description: string | null;
  status: DailyTaskStatus;
  position: number;
  createdAt: Date;
  updatedAt: Date;
  assignee: { name: string; image: string | null } | null;
}): HubDailyTaskDto {
  return {
    id: t.id,
    projectId: t.projectId,
    assigneeId: t.assigneeId,
    assigneeName: t.assignee?.name ?? null,
    assigneeAvatar: t.assignee?.image ?? null,
    taskDate: formatDateOnlyIso(t.taskDate),
    title: t.title,
    description: t.description,
    status: t.status,
    position: t.position,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

async function syncProjectProgressFromDailyTasks(projectId: string): Promise<number | null> {
  const allTasks = await prisma.projectDailyTask.findMany({
    where: { projectId },
    select: { status: true },
  });
  if (allTasks.length === 0) return null;
  const doneCount = allTasks.filter((t) => isDailyTaskCompleted(t.status)).length;
  const pct = Math.min(100, Math.round((doneCount / allTasks.length) * 100));
  await prisma.project.update({
    where: { id: projectId },
    data: { progress: pct },
  });
  return pct;
}

export async function getProjectHubWorkspace(
  projectId: string
): Promise<ActionResult<ProjectHubWorkspaceData>> {
  try {
    const auth = await requireModule("projects");
    if (!projectId) return fail("Project ID is required.");

    const canAccess = await canAccessProject(auth, projectId);
    if (!canAccess) {
      return fail("Forbidden. You do not have access to this project.");
    }

    const [projectRaw, currentUser, staffRaw, otherProjects] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        include: { client: { select: { companyName: true } } },
      }),
      prisma.user.findUnique({
        where: { id: auth.userId },
        select: { name: true },
      }),
      prisma.user.findMany({
        where: { isActive: true, clientId: null },
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          designation: true,
          employee: { select: { designation: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.project.findMany({
        select: {
          id: true,
          name: true,
          teamMembers: true,
          client: { select: { companyName: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    if (!projectRaw) return fail("Project not found.");
    const accessibleForwardTargets = await filterAccessibleProjects(auth, otherProjects);

    const baseProject = {
      id: projectRaw.id,
      name: projectRaw.name,
      clientName: projectRaw.client?.companyName ?? null,
      category: projectRaw.category,
      status: projectRaw.status,
      budget: serializeDecimal(projectRaw.budget),
      currency: projectRaw.currency,
      progress: projectRaw.progress,
      deadline: projectRaw.deadline ? formatDateOnlyIso(projectRaw.deadline) : null,
      teamMembers: normalizeStringArray(projectRaw.teamMembers),
      createdAt: projectRaw.createdAt.toISOString(),
      updatedAt: projectRaw.updatedAt.toISOString(),
    };

    const staffOptions = staffRaw.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      designation: u.employee?.designation ?? u.designation ?? null,
      avatarUrl: u.image ?? null,
    }));

    const forwardTargets = accessibleForwardTargets.map((p) => ({
      id: p.id,
      name: p.name,
      clientName: p.client?.companyName ?? null,
    }));

    try {
      if (
        !prisma.projectMessage ||
        !prisma.projectDailyTask ||
        !prisma.projectReadState
      ) {
        return ok({
          setupRequired: true,
          currentUserId: auth.userId,
          currentUserName: currentUser?.name ?? "Staff Member",
          isAdmin: auth.access.isAdmin,
          project: baseProject,
          staffOptions,
          messages: [],
          dailyTasks: [],
          forwardTargets,
        });
      }
      const [messagesRaw, dailyTasksRaw] = await Promise.all([
        prisma.projectMessage.findMany({
          where: { projectId },
          include: MESSAGE_INCLUDE,
          orderBy: { createdAt: "asc" },
        }),
        prisma.projectDailyTask.findMany({
          where: { projectId },
          include: { assignee: { select: { name: true, image: true } } },
          orderBy: [{ taskDate: "desc" }, { position: "asc" }, { createdAt: "asc" }],
        }),
        prisma.projectReadState.upsert({
          where: { projectId_userId: { projectId, userId: auth.userId } },
          create: { projectId, userId: auth.userId, lastReadAt: new Date() },
          update: { lastReadAt: new Date() },
        }),
      ]);

      return ok({
        setupRequired: false,
        currentUserId: auth.userId,
        currentUserName: currentUser?.name ?? "Staff Member",
        isAdmin: auth.access.isAdmin,
        project: baseProject,
        staffOptions,
        messages: messagesRaw.map((m) => serializeMessage(m, auth.userId)),
        dailyTasks: dailyTasksRaw.map(serializeDailyTask),
        forwardTargets,
      });
    } catch (hubErr: unknown) {
      if (isMissingTableError(hubErr)) {
        return ok({
          setupRequired: true,
          currentUserId: auth.userId,
          currentUserName: currentUser?.name ?? "Staff Member",
          isAdmin: auth.access.isAdmin,
          project: baseProject,
          staffOptions,
          messages: [],
          dailyTasks: [],
          forwardTargets,
        });
      }
      throw hubErr;
    }
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load Project Hub workspace.");
  }
}

const attachmentInputSchema = z.object({
  fileId: z.string().uuid(),
  originalName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(128),
  sizeBytes: z.number().int().min(1),
});

const sendMessageSchema = z.object({
  projectId: z.string().uuid(),
  type: MESSAGE_TYPE_SCHEMA.optional(),
  body: z.string().max(10000).optional().nullable(),
  replyToId: z.string().uuid().optional().nullable(),
  attachments: z.array(attachmentInputSchema).max(15).optional().default([]),
});

export async function sendProjectMessage(
  rawInput: z.input<typeof sendMessageSchema>
): Promise<ActionResult<HubMessageDto>> {
  try {
    const auth = await requireModule("projects");
    const parsed = sendMessageSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const allowed = await canAccessProject(auth, v.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    const cleanBody = v.body?.trim() || null;
    if (!cleanBody && v.attachments.length === 0) {
      return fail("Message text or attachment is required.");
    }

    if (v.replyToId) {
      const replyTarget = await prisma.projectMessage.findUnique({
        where: { id: v.replyToId },
        select: { projectId: true },
      });
      if (!replyTarget || replyTarget.projectId !== v.projectId) {
        return fail("Reply target message does not belong to this project.");
      }
    }

    if (v.attachments.length > 0) {
      const fileIds = Array.from(new Set(v.attachments.map((a) => a.fileId)));
      const storedFiles = await prisma.storedFile.findMany({
        where: { id: { in: fileIds } },
        select: { id: true, scope: true, entityId: true },
      });
      const validIds = new Set(
        storedFiles
          .filter(
            (f) => f.scope === "PROJECT_ATTACHMENT" && f.entityId === v.projectId
          )
          .map((f) => f.id)
      );
      if (validIds.size !== fileIds.length) {
        return fail(
          "One or more attachments are invalid or do not belong to this project."
        );
      }
    }

    const inferredType: ProjectMessageType =
      v.type ?? (v.attachments.length > 0 ? "MEDIA" : "TEXT");

    const created = await prisma.projectMessage.create({
      data: {
        projectId: v.projectId,
        senderId: auth.userId,
        type: inferredType,
        body: cleanBody,
        replyToId: v.replyToId || null,
        attachments:
          v.attachments.length > 0
            ? {
                create: v.attachments.map((att) => ({
                  fileId: att.fileId,
                  originalName: att.originalName,
                  mimeType: att.mimeType,
                  sizeBytes: att.sizeBytes,
                  isImage: att.mimeType.startsWith("image/"),
                })),
              }
            : undefined,
      },
      include: MESSAGE_INCLUDE,
    });

    await prisma.projectReadState.upsert({
      where: { projectId_userId: { projectId: v.projectId, userId: auth.userId } },
      create: { projectId: v.projectId, userId: auth.userId, lastReadAt: new Date() },
      update: { lastReadAt: new Date() },
    });

    revalidatePath(`/projects/${v.projectId}`);
    revalidatePath("/projects");
    return ok(serializeMessage(created, auth.userId));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to send message.");
  }
}

const editMessageSchema = z.object({
  messageId: z.string().uuid(),
  body: z.string().trim().min(1, "Message cannot be empty.").max(10000),
});

export async function editProjectMessage(
  rawInput: z.input<typeof editMessageSchema>
): Promise<ActionResult<HubMessageDto>> {
  try {
    const auth = await requireModule("projects");
    const parsed = editMessageSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const existing = await prisma.projectMessage.findUnique({
      where: { id: parsed.data.messageId },
      select: { id: true, senderId: true, projectId: true },
    });
    if (!existing) return fail("Message not found.");
    const allowed = await canAccessProject(auth, existing.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");
    if (existing.senderId !== auth.userId && !auth.access.isAdmin) {
      return fail("You can only edit your own messages.");
    }

    const updated = await prisma.projectMessage.update({
      where: { id: existing.id },
      data: {
        body: parsed.data.body,
        isEdited: true,
        editedAt: new Date(),
      },
      include: MESSAGE_INCLUDE,
    });

    revalidatePath(`/projects/${existing.projectId}`);
    return ok(serializeMessage(updated, auth.userId));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to edit message.");
  }
}

export async function deleteProjectMessage(
  messageId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("projects");
    if (!messageId) return fail("Message ID is required.");

    const existing = await prisma.projectMessage.findUnique({
      where: { id: messageId },
      select: { id: true, senderId: true, projectId: true },
    });
    if (!existing) return fail("Message not found.");
    const allowed = await canAccessProject(auth, existing.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");
    if (existing.senderId !== auth.userId && !auth.access.isAdmin) {
      return fail("You can only delete your own messages.");
    }

    await prisma.projectMessage.delete({ where: { id: existing.id } });
    revalidatePath(`/projects/${existing.projectId}`);
    revalidatePath("/projects");
    return ok({ id: existing.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete message.");
  }
}

const toggleReactionSchema = z.object({
  messageId: z.string().uuid(),
  emoji: z.string().trim().min(1).max(32),
});

export async function toggleMessageReaction(
  rawInput: z.input<typeof toggleReactionSchema>
): Promise<ActionResult<{ messageId: string; reactions: HubReactionGroupDto[] }>> {
  try {
    const auth = await requireModule("projects");
    const parsed = toggleReactionSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { messageId, emoji } = parsed.data;
    const messageRow = await prisma.projectMessage.findUnique({
      where: { id: messageId },
      select: { projectId: true },
    });
    if (!messageRow) return fail("Message not found.");
    const allowed = await canAccessProject(auth, messageRow.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    const existing = await prisma.projectMessageReaction.findUnique({
      where: {
        messageId_userId_emoji: { messageId, userId: auth.userId, emoji },
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.projectMessageReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.projectMessageReaction.create({
        data: { messageId, userId: auth.userId, emoji },
      });
    }

    const reactions = await prisma.projectMessageReaction.findMany({
      where: { messageId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });

    return ok({
      messageId,
      reactions: buildReactionGroups(reactions, auth.userId),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update reaction.");
  }
}

const forwardMessageSchema = z.object({
  messageId: z.string().uuid(),
  targetProjectId: z.string().uuid(),
});

export async function forwardProjectMessage(
  rawInput: z.input<typeof forwardMessageSchema>
): Promise<ActionResult<HubMessageDto>> {
  try {
    const auth = await requireModule("projects");
    const parsed = forwardMessageSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const [source, targetProject] = await Promise.all([
      prisma.projectMessage.findUnique({
        where: { id: parsed.data.messageId },
        include: {
          project: { select: { name: true } },
          attachments: true,
        },
      }),
      prisma.project.findUnique({
        where: { id: parsed.data.targetProjectId },
        select: { id: true },
      }),
    ]);

    if (!source) return fail("Source message not found.");
    if (!targetProject) return fail("Target project not found.");
    const [canSource, canTarget] = await Promise.all([
      canAccessProject(auth, source.projectId),
      canAccessProject(auth, targetProject.id),
    ]);
    if (!canSource || !canTarget) {
      return fail("Forbidden. You do not have access to both source and target projects.");
    }

    const forwarded = await prisma.projectMessage.create({
      data: {
        projectId: targetProject.id,
        senderId: auth.userId,
        type: source.type,
        body: source.body,
        forwardedFromId: source.id,
        forwardedFromProjectName: source.project.name,
        taskSummaryJson:
          source.taskSummaryJson !== null
            ? (source.taskSummaryJson as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        attachments:
          source.attachments.length > 0
            ? {
                create: source.attachments.map((att) => ({
                  fileId: att.fileId,
                  originalName: att.originalName,
                  mimeType: att.mimeType,
                  sizeBytes: att.sizeBytes,
                  isImage: att.isImage,
                })),
              }
            : undefined,
      },
      include: MESSAGE_INCLUDE,
    });

    revalidatePath(`/projects/${targetProject.id}`);
    revalidatePath("/projects");
    return ok(serializeMessage(forwarded, auth.userId));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to forward message.");
  }
}

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const createDailyTaskSchema = z.object({
  projectId: z.string().uuid(),
  taskDate: z.string().regex(dateRegex, "Invalid date format (YYYY-MM-DD)"),
  title: z.string().trim().min(1, "Task title is required").max(255),
  description: z.string().trim().max(10000).optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  status: DAILY_TASK_STATUS_SCHEMA.default("PENDING"),
});

export async function createDailyTask(
  rawInput: z.input<typeof createDailyTaskSchema>
): Promise<ActionResult<{ task: HubDailyTaskDto; projectProgress: number | null }>> {
  try {
    const auth = await requireModule("projects");
    const parsed = createDailyTaskSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const allowed = await canAccessProject(auth, v.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    const taskDateObj = parseIsoDateOnly(v.taskDate);
    const maxPos = await prisma.projectDailyTask.aggregate({
      where: { projectId: v.projectId, taskDate: taskDateObj },
      _max: { position: true },
    });

    const created = await prisma.projectDailyTask.create({
      data: {
        projectId: v.projectId,
        taskDate: taskDateObj,
        title: v.title,
        description: v.description || null,
        assigneeId: v.assigneeId || null,
        createdById: auth.userId,
        status: v.status,
        position: (maxPos._max.position ?? -1) + 1,
      },
      include: { assignee: { select: { name: true, image: true } } },
    });

    const projectProgress = await syncProjectProgressFromDailyTasks(v.projectId);
    revalidatePath(`/projects/${v.projectId}`);
    revalidatePath("/projects");

    return ok({ task: serializeDailyTask(created), projectProgress });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create daily task.");
  }
}

const updateDailyTaskStatusSchema = z.object({
  taskId: z.string().uuid(),
  status: DAILY_TASK_STATUS_SCHEMA,
});

export async function updateDailyTaskStatus(
  rawInput: z.input<typeof updateDailyTaskStatusSchema>
): Promise<ActionResult<{ task: HubDailyTaskDto; projectProgress: number | null }>> {
  try {
    const auth = await requireModule("projects");
    const parsed = updateDailyTaskStatusSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const existingTask = await prisma.projectDailyTask.findUnique({
      where: { id: parsed.data.taskId },
      select: { projectId: true },
    });
    if (!existingTask) return fail("Task not found.");
    const allowed = await canAccessProject(auth, existingTask.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    const updated = await prisma.projectDailyTask.update({
      where: { id: parsed.data.taskId },
      data: { status: parsed.data.status },
      include: { assignee: { select: { name: true, image: true } } },
    });

    const projectProgress = await syncProjectProgressFromDailyTasks(updated.projectId);
    revalidatePath(`/projects/${updated.projectId}`);
    revalidatePath("/projects");

    return ok({ task: serializeDailyTask(updated), projectProgress });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update task status.");
  }
}

export async function deleteDailyTask(
  taskId: string
): Promise<ActionResult<{ id: string; projectProgress: number | null }>> {
  try {
    const auth = await requireModule("projects");
    if (!taskId) return fail("Task ID is required.");

    const existing = await prisma.projectDailyTask.findUnique({
      where: { id: taskId },
      select: { id: true, projectId: true },
    });
    if (!existing) return fail("Task not found.");
    const allowed = await canAccessProject(auth, existing.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    await prisma.projectDailyTask.delete({ where: { id: existing.id } });
    const projectProgress = await syncProjectProgressFromDailyTasks(existing.projectId);
    revalidatePath(`/projects/${existing.projectId}`);
    revalidatePath("/projects");

    return ok({ id: existing.id, projectProgress });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete daily task.");
  }
}

const sendTaskReplySchema = z.object({
  projectId: z.string().uuid(),
  taskIds: z.array(z.string().uuid()).min(1, "Select at least one task."),
  newStatus: DAILY_TASK_STATUS_SCHEMA.optional(),
  comment: z.string().max(4000).optional().nullable(),
  replyToId: z.string().uuid().optional().nullable(),
  attachments: z.array(attachmentInputSchema).max(10).optional().default([]),
});

export async function sendTaskStatusReply(
  rawInput: z.input<typeof sendTaskReplySchema>
): Promise<
  ActionResult<{
    message: HubMessageDto;
    updatedTasks: HubDailyTaskDto[];
    projectProgress: number | null;
  }>
> {
  try {
    const auth = await requireModule("projects");
    const parsed = sendTaskReplySchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const allowed = await canAccessProject(auth, v.projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    if (v.replyToId) {
      const replyTarget = await prisma.projectMessage.findUnique({
        where: { id: v.replyToId },
        select: { projectId: true },
      });
      if (!replyTarget || replyTarget.projectId !== v.projectId) {
        return fail("Reply target message does not belong to this project.");
      }
    }

    if (v.attachments.length > 0) {
      const fileIds = Array.from(new Set(v.attachments.map((a) => a.fileId)));
      const storedFiles = await prisma.storedFile.findMany({
        where: { id: { in: fileIds } },
        select: { id: true, scope: true, entityId: true },
      });
      const validIds = new Set(
        storedFiles
          .filter(
            (f) => f.scope === "PROJECT_ATTACHMENT" && f.entityId === v.projectId
          )
          .map((f) => f.id)
      );
      if (validIds.size !== fileIds.length) {
        return fail(
          "One or more attachments are invalid or do not belong to this project."
        );
      }
    }

    if (v.newStatus) {
      await prisma.projectDailyTask.updateMany({
        where: { id: { in: v.taskIds }, projectId: v.projectId },
        data: { status: v.newStatus },
      });
    }

    const [selectedTasks, projectProgress] = await Promise.all([
      prisma.projectDailyTask.findMany({
        where: { id: { in: v.taskIds }, projectId: v.projectId },
        include: { assignee: { select: { name: true, image: true } } },
        orderBy: [{ taskDate: "desc" }, { position: "asc" }],
      }),
      syncProjectProgressFromDailyTasks(v.projectId),
    ]);

    if (selectedTasks.length === 0) return fail("Selected tasks not found.");

    const primaryDate = selectedTasks[0].taskDate;
    const sameDayTasks = await prisma.projectDailyTask.findMany({
      where: { projectId: v.projectId, taskDate: primaryDate },
      select: { status: true },
    });

    const snapshot: HubTaskUpdateSnapshot = {
      tasks: selectedTasks.map((t) => ({
        id: t.id,
        title: t.title,
        taskDate: formatDateOnlyIso(t.taskDate),
        status: t.status,
      })),
      doneCount: sameDayTasks.filter((t) => isDailyTaskCompleted(t.status)).length,
      totalCount: sameDayTasks.length,
      targetDate: formatDateOnlyIso(primaryDate),
    };

    const createdMsg = await prisma.projectMessage.create({
      data: {
        projectId: v.projectId,
        senderId: auth.userId,
        type: "TASK_UPDATE",
        body: v.comment?.trim() || null,
        replyToId: v.replyToId || null,
        taskSummaryJson: snapshot as unknown as Prisma.InputJsonValue,
        attachments:
          v.attachments.length > 0
            ? {
                create: v.attachments.map((att) => ({
                  fileId: att.fileId,
                  originalName: att.originalName,
                  mimeType: att.mimeType,
                  sizeBytes: att.sizeBytes,
                  isImage: att.mimeType.startsWith("image/"),
                })),
              }
            : undefined,
      },
      include: MESSAGE_INCLUDE,
    });

    await prisma.projectReadState.upsert({
      where: { projectId_userId: { projectId: v.projectId, userId: auth.userId } },
      create: { projectId: v.projectId, userId: auth.userId, lastReadAt: new Date() },
      update: { lastReadAt: new Date() },
    });

    revalidatePath(`/projects/${v.projectId}`);
    revalidatePath("/projects");

    return ok({
      message: serializeMessage(createdMsg, auth.userId),
      updatedTasks: selectedTasks.map(serializeDailyTask),
      projectProgress,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to post task status update.");
  }
}

/**
 * Lightweight background sync so multiple users chatting in the same Project Hub
 * see new messages, reactions, edits, deletes, and daily tasks automatically.
 */
export async function syncProjectHubState(
  projectId: string
): Promise<
  ActionResult<{
    messages: HubMessageDto[];
    dailyTasks: HubDailyTaskDto[];
    projectProgress: number;
  }>
> {
  try {
    const auth = await requireModule("projects");
    if (!projectId) return fail("Project ID is required.");

    const allowed = await canAccessProject(auth, projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    if (
      !prisma.projectMessage ||
      !prisma.projectDailyTask ||
      !prisma.projectReadState
    ) {
      return fail("Project Hub models unavailable.");
    }

    const [projectRow, messagesRaw, dailyTasksRaw] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        select: { progress: true },
      }),
      prisma.projectMessage.findMany({
        where: { projectId },
        include: MESSAGE_INCLUDE,
        orderBy: { createdAt: "asc" },
      }),
      prisma.projectDailyTask.findMany({
        where: { projectId },
        include: { assignee: { select: { name: true, image: true } } },
        orderBy: [{ taskDate: "desc" }, { position: "asc" }, { createdAt: "asc" }],
      }),
      prisma.projectReadState.upsert({
        where: { projectId_userId: { projectId, userId: auth.userId } },
        create: { projectId, userId: auth.userId, lastReadAt: new Date() },
        update: { lastReadAt: new Date() },
      }),
    ]);

    if (!projectRow) return fail("Project not found.");

    return ok({
      messages: messagesRaw.map((m) => serializeMessage(m, auth.userId)),
      dailyTasks: dailyTasksRaw.map(serializeDailyTask),
      projectProgress: projectRow.progress,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to sync Project Hub.");
  }
}

/**
 * Compact WhatsApp-style list of all projects for the floating Project Chat widget.
 */
export async function listQuickChatProjects(): Promise<
  ActionResult<{ projects: QuickChatProjectDto[]; totalUnread: number }>
> {
  try {
    const auth = await requireModule("projects");

    if (
      !prisma.projectMessage ||
      !prisma.projectDailyTask ||
      !prisma.projectReadState
    ) {
      return ok({ projects: [], totalUnread: 0 });
    }

    const projectsRaw = await prisma.project.findMany({
      include: {
        client: { select: { companyName: true } },
        dailyTasks: { select: { status: true } },
        messages: {
          take: 1,
          orderBy: { createdAt: "desc" },
          include: {
            sender: { select: { name: true } },
            attachments: { select: { isImage: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const projectsAccessible = await filterAccessibleProjects(auth, projectsRaw);
    const accessibleIds = projectsAccessible.map((p) => p.id);

    const [readStates, otherMessages] =
      accessibleIds.length > 0
        ? await Promise.all([
            prisma.projectReadState.findMany({
              where: { userId: auth.userId, projectId: { in: accessibleIds } },
              select: { projectId: true, lastReadAt: true },
            }),
            prisma.projectMessage.findMany({
              where: {
                projectId: { in: accessibleIds },
                senderId: { not: auth.userId },
              },
              select: { projectId: true, createdAt: true },
            }),
          ])
        : [[], []];

    const readMap = new Map<string, Date>();
    for (const rs of readStates) {
      readMap.set(rs.projectId, rs.lastReadAt);
    }

    const unreadMap = new Map<string, number>();
    for (const msg of otherMessages) {
      const lastRead = readMap.get(msg.projectId);
      if (!lastRead || msg.createdAt > lastRead) {
        unreadMap.set(msg.projectId, (unreadMap.get(msg.projectId) ?? 0) + 1);
      }
    }

    let totalUnread = 0;
    const projects: QuickChatProjectDto[] = projectsAccessible.map((p) => {
      const lastMsg = p.messages[0] ?? null;
      const unread = unreadMap.get(p.id) ?? 0;
      totalUnread += unread;
      const remainingTasks = p.dailyTasks.filter(
        (t) => !isDailyTaskCompleted(t.status)
      ).length;

      let lastMessageText: string | null = null;
      if (lastMsg) {
        if (lastMsg.body && lastMsg.body.trim().length > 0) {
          lastMessageText = lastMsg.body.trim();
        } else if (lastMsg.type === "TASK_UPDATE") {
          lastMessageText = "Daily Task Update";
        } else if (lastMsg.attachments.some((a) => a.isImage)) {
          lastMessageText = "Photo";
        } else if (lastMsg.attachments.length > 0) {
          lastMessageText = `${lastMsg.attachments.length} attachment(s)`;
        }
      }

      return {
        id: p.id,
        name: p.name,
        clientName: p.client?.companyName ?? null,
        status: p.status,
        unreadCount: unread,
        remainingTasks,
        lastMessageText,
        lastMessageSender: lastMsg?.sender.name ?? null,
        lastMessageAt: lastMsg ? lastMsg.createdAt.toISOString() : null,
      };
    });

    projects.sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) {
        return b.lastMessageAt.localeCompare(a.lastMessageAt);
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return a.name.localeCompare(b.name);
    });

    return ok({ projects, totalUnread });
  } catch (err: unknown) {
    if (isMissingTableError(err)) {
      return ok({ projects: [], totalUnread: 0 });
    }
    return handleActionError(err, "Failed to load project chats.");
  }
}
