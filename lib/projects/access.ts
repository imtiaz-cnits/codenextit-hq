import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { EffectiveAccess } from "@/lib/rbac";

export interface ProjectAclContext {
  userId: string;
  access: EffectiveAccess;
}

function normalizeTeamTokens(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
}

/**
 * Loads normalized identifiers representing a staff user for matching legacy/v2
 * `projects.teamMembers` JSON entries (user ID, name, email, employee ID, full name).
 */
export async function getProjectMemberTokens(userId: string): Promise<Set<string>> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      employee: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
  });

  const tokens = new Set<string>([userId.trim().toLowerCase()]);
  if (!user) return tokens;

  if (user.name?.trim()) tokens.add(user.name.trim().toLowerCase());
  if (user.email?.trim()) tokens.add(user.email.trim().toLowerCase());
  if (user.employee?.id?.trim()) tokens.add(user.employee.id.trim().toLowerCase());
  if (user.employee?.fullName?.trim()) {
    tokens.add(user.employee.fullName.trim().toLowerCase());
  }

  return tokens;
}

export function isUserInTeamMembers(
  teamMembers: Prisma.JsonValue | null | undefined,
  tokens: Set<string>
): boolean {
  const members = normalizeTeamTokens(teamMembers);
  return members.some((m) => tokens.has(m));
}

/**
 * Enforces per-project access control:
 * - Requires active staff role + `projects` module permission (or `super_admin`).
 * - Grants access to `admin` / `super_admin` for any existing project.
 * - Non-admin staff must match an entry in `project.teamMembers`.
 */
export async function canAccessProject(
  ctx: ProjectAclContext,
  projectId: string
): Promise<boolean> {
  if (!projectId || !ctx.access.isStaff) return false;
  if (!ctx.access.isSuperAdmin && !ctx.access.permissions.includes("projects")) {
    return false;
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, teamMembers: true },
  });

  if (!project) return false;
  if (ctx.access.isAdmin) return true;

  const tokens = await getProjectMemberTokens(ctx.userId);
  return isUserInTeamMembers(project.teamMembers, tokens);
}

/**
 * Filters a list of projects to only those accessible to the current staff member.
 */
export async function filterAccessibleProjects<
  T extends { teamMembers: Prisma.JsonValue | null },
>(ctx: ProjectAclContext, projects: T[]): Promise<T[]> {
  if (!ctx.access.isStaff) return [];
  if (!ctx.access.isSuperAdmin && !ctx.access.permissions.includes("projects")) {
    return [];
  }
  if (ctx.access.isAdmin) return projects;

  const tokens = await getProjectMemberTokens(ctx.userId);
  return projects.filter((p) => isUserInTeamMembers(p.teamMembers, tokens));
}
