"use server";

import { revalidatePath } from "next/cache";
import { Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import { formatDateOnlyIso, parseIsoDateOnly } from "@/lib/billing/helpers";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

export interface TaskTimeLogDto {
  id: string;
  taskId: string;
  userId: string;
  userName: string;
  durationSeconds: number;
  description: string | null;
  loggedAt: string;
}

export interface TaskDto {
  id: string;
  projectId: string;
  projectName: string;
  clientName: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  tags: string[];
  position: number;
  totalSeconds: number;
  timeLogs: TaskTimeLogDto[];
  createdAt: string;
  updatedAt: string;
}

export interface TasksPageData {
  tasks: TaskDto[];
  projects: Array<{ id: string; name: string; clientName: string | null }>;
  staffOptions: Array<{ id: string; name: string; email: string }>;
  currentUserId: string;
  isAdmin: boolean;
}

function normalizeTags(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is string => typeof t === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const taskFormSchema = z.object({
  id: z.string().uuid().optional(),
  projectId: z.string().uuid("Select a valid project"),
  assigneeId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1, "Task title is required").max(255),
  description: z.string().trim().max(5000).optional().nullable(),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.NORMAL),
  dueDate: z
    .string()
    .regex(dateRegex, "Due date must be YYYY-MM-DD")
    .optional()
    .nullable(),
  tags: z.array(z.string().trim().min(1).max(64)).optional().default([]),
});

const timeLogSchema = z.object({
  taskId: z.string().uuid("Invalid task ID"),
  durationMinutes: z.coerce.number().int().min(1, "Enter at least 1 minute").max(10000),
  description: z.string().trim().max(2000).optional().nullable(),
});

export async function listTasks(filters?: {
  projectId?: string | null;
  assigneeId?: string | null;
  status?: TaskStatus | null;
  priority?: TaskPriority | null;
  onlyMine?: boolean;
}): Promise<ActionResult<TasksPageData>> {
  try {
    const auth = await requireModule("tasks");

    const where: Prisma.TaskWhereInput = {};
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.onlyMine) {
      where.assigneeId = auth.userId;
    } else if (filters?.assigneeId) {
      where.assigneeId = filters.assigneeId;
    }
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;

    const [tasksRaw, projectsRaw, staffOptions] = await Promise.all([
      prisma.task.findMany({
        where,
        include: {
          project: {
            select: {
              id: true,
              name: true,
              client: { select: { companyName: true } },
            },
          },
          assignee: { select: { id: true, name: true } },
          timeLogs: {
            include: { user: { select: { id: true, name: true } } },
            orderBy: { loggedAt: "desc" },
          },
        },
        orderBy: [{ status: "asc" }, { position: "asc" }, { updatedAt: "desc" }],
      }),
      prisma.project.findMany({
        include: { client: { select: { companyName: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        where: { isActive: true, clientId: null },
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const tasks: TaskDto[] = tasksRaw.map((t) => {
      const totalSeconds = t.timeLogs.reduce((sum, l) => sum + l.durationSeconds, 0);
      return {
        id: t.id,
        projectId: t.projectId,
        projectName: t.project.name,
        clientName: t.project.client?.companyName ?? null,
        assigneeId: t.assigneeId,
        assigneeName: t.assignee?.name ?? null,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ? formatDateOnlyIso(t.dueDate) : null,
        tags: normalizeTags(t.tags),
        position: t.position,
        totalSeconds,
        timeLogs: t.timeLogs.map((l) => ({
          id: l.id,
          taskId: l.taskId,
          userId: l.userId,
          userName: l.user.name,
          durationSeconds: l.durationSeconds,
          description: l.description,
          loggedAt: l.loggedAt.toISOString(),
        })),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      };
    });

    return ok({
      tasks,
      projects: projectsRaw.map((p) => ({
        id: p.id,
        name: p.name,
        clientName: p.client?.companyName ?? null,
      })),
      staffOptions,
      currentUserId: auth.userId,
      isAdmin: auth.access.isAdmin,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load tasks");
  }
}

export async function createTask(
  rawInput: z.input<typeof taskFormSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("tasks");
    const parsed = taskFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.task.create({
      data: {
        projectId: v.projectId,
        assigneeId: v.assigneeId || null,
        title: v.title,
        description: v.description || null,
        status: v.status,
        priority: v.priority,
        dueDate: v.dueDate ? parseIsoDateOnly(v.dueDate) : null,
        tags: v.tags as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    if (v.assigneeId && v.assigneeId !== auth.userId) {
      await prisma.notification
        .create({
          data: {
            userId: v.assigneeId,
            title: "New task assigned",
            body: v.title,
            type: "info",
            link: "/tasks",
          },
        })
        .catch(() => undefined);
    }

    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create task");
  }
}

export async function updateTask(
  rawInput: z.input<typeof taskFormSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("tasks");
    const parsed = taskFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));
    const v = parsed.data;
    const taskId = v.id;
    if (!taskId) return fail("Task ID is required");

    await prisma.task.update({
      where: { id: taskId },
      data: {
        projectId: v.projectId,
        assigneeId: v.assigneeId || null,
        title: v.title,
        description: v.description || null,
        status: v.status,
        priority: v.priority,
        dueDate: v.dueDate ? parseIsoDateOnly(v.dueDate) : null,
        tags: v.tags as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok({ id: taskId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update task");
  }
}

export async function updateTaskStatus(
  id: string,
  status: TaskStatus
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("tasks");
    const parsedStatus = z.nativeEnum(TaskStatus).safeParse(status);
    if (!id || !parsedStatus.success) return fail("Invalid task status");

    await prisma.task.update({
      where: { id },
      data: { status: parsedStatus.data },
    });

    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update task status");
  }
}

export async function deleteTask(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("tasks");
    if (!id) return fail("Task ID is required");

    await prisma.task.delete({ where: { id } });
    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete task");
  }
}

export async function addTimeLog(
  rawInput: z.input<typeof timeLogSchema>
): Promise<ActionResult<TaskTimeLogDto>> {
  try {
    const auth = await requireModule("tasks");
    const parsed = timeLogSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.timeLog.create({
      data: {
        taskId: v.taskId,
        userId: auth.userId,
        durationSeconds: v.durationMinutes * 60,
        description: v.description || null,
      },
      include: { user: { select: { name: true } } },
    });

    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok({
      id: created.id,
      taskId: created.taskId,
      userId: created.userId,
      userName: created.user.name,
      durationSeconds: created.durationSeconds,
      description: created.description,
      loggedAt: created.loggedAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to log time");
  }
}

export async function deleteTimeLog(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("tasks");
    if (!id) return fail("Time log ID is required");

    const log = await prisma.timeLog.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });
    if (!log) return fail("Time log not found");
    if (!auth.access.isAdmin && log.userId !== auth.userId) {
      return fail("You can only delete your own time logs.");
    }

    await prisma.timeLog.delete({ where: { id } });
    revalidatePath("/tasks");
    revalidatePath("/projects");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete time log");
  }
}
