"use server";

import { revalidatePath } from "next/cache";
import { Prisma, ProjectCategory, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canAccessProject, filterAccessibleProjects } from "@/lib/projects/access";
import { requireModule } from "@/lib/rbac";
import {
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { parseDomainProjectLink } from "@/lib/domain-project-link";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

export interface ProjectDomainBadge {
  id: string;
  domainName: string;
  renewalDate: string;
  daysRemaining: number;
}

export interface ProjectDto {
  id: string;
  clientId: string | null;
  clientName: string | null;
  name: string;
  description: string | null;
  category: ProjectCategory;
  status: ProjectStatus;
  budget: number;
  currency: string;
  progress: number;
  deadline: string | null;
  teamMembers: string[];
  domains: ProjectDomainBadge[];
  taskTotal: number;
  taskDone: number;
  todayTaskTotal: number;
  todayTaskDone: number;
  dailyTaskTotal: number;
  dailyTaskDone: number;
  dailyTaskRemaining: number;
  unreadCount: number;
  loggedHours: number;
  createdAt: string;
  updatedAt: string;
}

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

export interface ProjectsPageData {
  projects: ProjectDto[];
  clients: Array<{ id: string; companyName: string }>;
  staffOptions: Array<{
    id: string;
    name: string;
    email: string;
    designation?: string | null;
    avatarUrl?: string | null;
  }>;
  isAdmin: boolean;
}

function normalizeStringArray(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const projectFormSchema = z.object({
  id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1, "Project name is required").max(191),
  description: z.string().trim().max(5000).optional().nullable(),
  category: z.nativeEnum(ProjectCategory).default(ProjectCategory.OTHER),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.PLANNING),
  budget: z.coerce.number().min(0).max(1000000000).default(0),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  deadline: z
    .string()
    .regex(dateRegex, "Deadline must be YYYY-MM-DD")
    .optional()
    .nullable(),
  teamMembers: z.array(z.string().trim().min(1).max(120)).optional().default([]),
});

export async function listProjects(): Promise<ActionResult<ProjectsPageData>> {
  try {
    const auth = await requireModule("projects");

    const now = new Date();
    const todayDateOnly = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    );

    const todayIsoDate = parseIsoDateOnly(getDhakaTodayIso());
    const [projectsRaw, clients, staffOptions, domainsRaw] = await Promise.all([
      prisma.project.findMany({
        include: {
          client: { select: { id: true, companyName: true } },
          tasks: {
            select: {
              status: true,
              timeLogs: { select: { durationSeconds: true } },
            },
          },
        },
        orderBy: [{ updatedAt: "desc" }],
      }),
      prisma.client.findMany({
        select: { id: true, companyName: true },
        orderBy: { companyName: "asc" },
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
      prisma.clientDomain.findMany({
        orderBy: { renewalDate: "asc" },
        select: {
          id: true,
          domainName: true,
          clientId: true,
          renewalDate: true,
          notes: true,
        },
      }),
    ]);

    const domainsByProject = new Map<string, ProjectDomainBadge[]>();
    const domainsByClient = new Map<string, ProjectDomainBadge[]>();
    for (const d of domainsRaw) {
      const badge: ProjectDomainBadge = {
        id: d.id,
        domainName: d.domainName,
        renewalDate: formatDateOnlyIso(d.renewalDate),
        daysRemaining: diffCalendarDays(d.renewalDate, todayIsoDate),
      };
      const { projectId } = parseDomainProjectLink(d.notes);
      if (projectId) {
        const list = domainsByProject.get(projectId) ?? [];
        list.push(badge);
        domainsByProject.set(projectId, list);
      }
      if (d.clientId) {
        const list = domainsByClient.get(d.clientId) ?? [];
        list.push(badge);
        domainsByClient.set(d.clientId, list);
      }
    }

    const projectsAccessible = await filterAccessibleProjects(auth, projectsRaw);
    const accessibleIds = projectsAccessible.map((p) => p.id);

    // Fetch Project Hub summaries gracefully so /projects still loads before SQL migration
    const todayDoneMap = new Map<string, number>();
    const todayTotalMap = new Map<string, number>();
    const allDailyTotalMap = new Map<string, number>();
    const allDailyDoneMap = new Map<string, number>();
    const allDailyRemainingMap = new Map<string, number>();
    const unreadMap = new Map<string, number>();

    try {
      if (
        !prisma.projectDailyTask ||
        !prisma.projectReadState ||
        !prisma.projectMessage
      ) {
        throw new Error("Project Hub Prisma delegates not loaded yet");
      }
      const [allDailyTasks, readStates, recentMessages] =
        accessibleIds.length > 0
          ? await Promise.all([
              prisma.projectDailyTask.findMany({
                where: { projectId: { in: accessibleIds } },
                select: { projectId: true, status: true, taskDate: true },
              }),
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
          : [[], [], []];

      const todayTime = todayDateOnly.getTime();
      for (const dt of allDailyTasks) {
        const isDone = dt.status === "DONE" || dt.status === "SUCCESSFUL";
        allDailyTotalMap.set(
          dt.projectId,
          (allDailyTotalMap.get(dt.projectId) ?? 0) + 1
        );
        if (isDone) {
          allDailyDoneMap.set(
            dt.projectId,
            (allDailyDoneMap.get(dt.projectId) ?? 0) + 1
          );
        } else {
          allDailyRemainingMap.set(
            dt.projectId,
            (allDailyRemainingMap.get(dt.projectId) ?? 0) + 1
          );
        }
        if (dt.taskDate.getTime() === todayTime) {
          todayTotalMap.set(
            dt.projectId,
            (todayTotalMap.get(dt.projectId) ?? 0) + 1
          );
          if (isDone) {
            todayDoneMap.set(
              dt.projectId,
              (todayDoneMap.get(dt.projectId) ?? 0) + 1
            );
          }
        }
      }

      const lastReadByProject = new Map<string, number>();
      for (const rs of readStates) {
        lastReadByProject.set(rs.projectId, rs.lastReadAt.getTime());
      }

      for (const msg of recentMessages) {
        const lastRead = lastReadByProject.get(msg.projectId) ?? 0;
        if (msg.createdAt.getTime() > lastRead) {
          unreadMap.set(msg.projectId, (unreadMap.get(msg.projectId) ?? 0) + 1);
        }
      }
    } catch (hubErr: unknown) {
      const msg = hubErr instanceof Error ? hubErr.message : "";
      if (
        !isMissingTableError(hubErr) &&
        !msg.includes("Project Hub Prisma delegates not loaded yet")
      ) {
        throw hubErr;
      }
    }

    const projects: ProjectDto[] = projectsAccessible.map((p) => {
      const taskTotal = p.tasks.length;
      const taskDone = p.tasks.filter((t) => t.status === "DONE").length;
      const totalSeconds = p.tasks.reduce(
        (sum, t) =>
          sum + t.timeLogs.reduce((inner, l) => inner + l.durationSeconds, 0),
        0
      );

      const seenDomainIds = new Set<string>();
      const linkedDomains: ProjectDomainBadge[] = [];
      for (const d of [
        ...(domainsByProject.get(p.id) ?? []),
        ...(p.clientId ? domainsByClient.get(p.clientId) ?? [] : []),
      ]) {
        if (seenDomainIds.has(d.id)) continue;
        seenDomainIds.add(d.id);
        linkedDomains.push(d);
      }

      return {
        id: p.id,
        clientId: p.clientId,
        clientName: p.client?.companyName ?? null,
        name: p.name,
        description: p.description,
        category: p.category,
        status: p.status,
        budget: serializeDecimal(p.budget),
        currency: p.currency,
        progress: p.progress,
        deadline: p.deadline ? formatDateOnlyIso(p.deadline) : null,
        teamMembers: normalizeStringArray(p.teamMembers),
        domains: linkedDomains,
        taskTotal,
        taskDone,
        todayTaskTotal: todayTotalMap.get(p.id) ?? 0,
        todayTaskDone: todayDoneMap.get(p.id) ?? 0,
        dailyTaskTotal: allDailyTotalMap.get(p.id) ?? 0,
        dailyTaskDone: allDailyDoneMap.get(p.id) ?? 0,
        dailyTaskRemaining: allDailyRemainingMap.get(p.id) ?? 0,
        unreadCount: unreadMap.get(p.id) ?? 0,
        loggedHours: toMoney(totalSeconds / 3600),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return ok({
      projects,
      clients,
      staffOptions: staffOptions.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        designation: u.employee?.designation ?? u.designation ?? null,
        avatarUrl: u.image ?? null,
      })),
      isAdmin: auth.access.isAdmin,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load projects");
  }
}

export async function createProject(
  rawInput: z.input<typeof projectFormSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("projects");
    const parsed = projectFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const teamMembers = [...v.teamMembers];
    if (!auth.access.isAdmin) {
      const creator = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { name: true },
      });
      if (creator?.name && !teamMembers.includes(creator.name)) {
        teamMembers.push(creator.name);
      }
    }

    const created = await prisma.project.create({
      data: {
        clientId: v.clientId || null,
        name: v.name,
        description: v.description || null,
        category: v.category,
        status: v.status,
        budget: toPrismaDecimal(v.budget),
        currency: "BDT",
        progress: v.progress,
        deadline: v.deadline ? parseIsoDateOnly(v.deadline) : null,
        teamMembers: teamMembers as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    revalidatePath("/projects");
    revalidatePath("/dashboard");
    revalidatePath("/portal");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create project");
  }
}

export async function updateProject(
  rawInput: z.input<typeof projectFormSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("projects");
    const parsed = projectFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));
    const v = parsed.data;
    const projectId = v.id;
    if (!projectId) return fail("Project ID is required");

    const allowed = await canAccessProject(auth, projectId);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    await prisma.project.update({
      where: { id: projectId },
      data: {
        clientId: v.clientId || null,
        name: v.name,
        description: v.description || null,
        category: v.category,
        status: v.status,
        budget: toPrismaDecimal(v.budget),
        currency: "BDT",
        progress: v.progress,
        deadline: v.deadline ? parseIsoDateOnly(v.deadline) : null,
        teamMembers: v.teamMembers as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/projects");
    revalidatePath("/dashboard");
    revalidatePath("/portal");
    return ok({ id: projectId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update project");
  }
}

export async function updateProjectStatus(
  id: string,
  status: ProjectStatus
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("projects");
    const statusParsed = z.nativeEnum(ProjectStatus).safeParse(status);
    if (!id || !statusParsed.success) return fail("Invalid project status");

    const allowed = await canAccessProject(auth, id);
    if (!allowed) return fail("Forbidden. You do not have access to this project.");

    await prisma.project.update({
      where: { id },
      data: {
        status: statusParsed.data,
        ...(statusParsed.data === ProjectStatus.COMPLETED ? { progress: 100 } : {}),
      },
    });

    revalidatePath("/projects");
    revalidatePath("/dashboard");
    revalidatePath("/portal");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update project status");
  }
}

export async function deleteProject(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("projects");
    if (!auth.access.isAdmin) {
      return fail("Forbidden. Only administrators can delete projects.");
    }
    if (!id) return fail("Project ID is required");

    await prisma.project.delete({ where: { id } });
    revalidatePath("/projects");
    revalidatePath("/dashboard");
    revalidatePath("/portal");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete project");
  }
}
