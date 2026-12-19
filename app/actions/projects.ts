"use server";

import { revalidatePath } from "next/cache";
import { Prisma, ProjectCategory, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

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
  taskTotal: number;
  taskDone: number;
  loggedHours: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectsPageData {
  projects: ProjectDto[];
  clients: Array<{ id: string; companyName: string }>;
  staffOptions: Array<{ id: string; name: string; email: string }>;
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
  currency: z.string().trim().min(3).max(10).default("BDT"),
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

    const [projectsRaw, clients, staffOptions] = await Promise.all([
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
        where: { status: { not: "ARCHIVED" } },
        select: { id: true, companyName: true },
        orderBy: { companyName: "asc" },
      }),
      prisma.user.findMany({
        where: { isActive: true, clientId: null },
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const projects: ProjectDto[] = projectsRaw.map((p) => {
      const taskTotal = p.tasks.length;
      const taskDone = p.tasks.filter((t) => t.status === "DONE").length;
      const totalSeconds = p.tasks.reduce(
        (sum, t) =>
          sum + t.timeLogs.reduce((inner, l) => inner + l.durationSeconds, 0),
        0
      );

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
        taskTotal,
        taskDone,
        loggedHours: toMoney(totalSeconds / 3600),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return ok({
      projects,
      clients,
      staffOptions,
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
    await requireModule("projects");
    const parsed = projectFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.project.create({
      data: {
        clientId: v.clientId || null,
        name: v.name,
        description: v.description || null,
        category: v.category,
        status: v.status,
        budget: toPrismaDecimal(v.budget),
        currency: v.currency.toUpperCase(),
        progress: v.progress,
        deadline: v.deadline ? parseIsoDateOnly(v.deadline) : null,
        teamMembers: v.teamMembers as Prisma.InputJsonValue,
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
    await requireModule("projects");
    const parsed = projectFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));
    const v = parsed.data;
    const projectId = v.id;
    if (!projectId) return fail("Project ID is required");

    await prisma.project.update({
      where: { id: projectId },
      data: {
        clientId: v.clientId || null,
        name: v.name,
        description: v.description || null,
        category: v.category,
        status: v.status,
        budget: toPrismaDecimal(v.budget),
        currency: v.currency.toUpperCase(),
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
    await requireModule("projects");
    const statusParsed = z.nativeEnum(ProjectStatus).safeParse(status);
    if (!id || !statusParsed.success) return fail("Invalid project status");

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
    await requireModule("projects");
    if (!id) return fail("Project ID is required");

    await prisma.project.delete({ where: { id } });
    revalidatePath("/projects");
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    revalidatePath("/portal");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete project");
  }
}
