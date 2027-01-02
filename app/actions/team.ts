"use server";

import { revalidatePath } from "next/cache";
import type { EmployeeStatus, EmploymentType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACTOR", "INTERN"] as const;
const EMPLOYEE_STATUSES = ["ACTIVE", "ON_LEAVE", "DISABLED", "TERMINATED"] as const;

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const employeeInputSchema = z.object({
  userId: z.string().uuid("Invalid user ID").optional().nullable(),
  employeeCode: optionalTrimmed(64),
  fullName: z.string().trim().min(1, "Full name is required").max(191),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .max(191)
    .optional()
    .nullable()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
  designation: optionalTrimmed(120),
  department: z.string().trim().min(1, "Department is required").max(100).default("Engineering"),
  phone: optionalTrimmed(50),
  bloodGroup: optionalTrimmed(16),
  emergencyContact: optionalTrimmed(191),
  avatarUrl: optionalTrimmed(2000),
  joinedAt: z.string().trim().min(8, "Joining date is required"),
  baseSalary: z.coerce.number().min(0, "Base salary cannot be negative").default(0),
  currency: z.string().trim().min(3).max(10).default("BDT"),
  employmentType: z.enum(EMPLOYMENT_TYPES).default("FULL_TIME"),
  status: z.enum(EMPLOYEE_STATUSES).default("ACTIVE"),
  officeStart: optionalTrimmed(16),
  officeEnd: optionalTrimmed(16),
  attendanceEnabled: z.boolean().default(true),
  notes: optionalTrimmed(4000),
});

const updateEmployeeSchema = employeeInputSchema.extend({
  id: z.string().uuid("Invalid employee ID"),
});

export interface SerializedEmployee {
  id: string;
  userId: string | null;
  employeeCode: string | null;
  fullName: string;
  email: string | null;
  designation: string | null;
  department: string;
  phone: string | null;
  bloodGroup: string | null;
  emergencyContact: string | null;
  avatarUrl: string | null;
  joinedAt: string;
  baseSalary: number | null; // Stripped (null) on server for non-admin callers
  currency: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  officeStart: string | null;
  officeEnd: string | null;
  attendanceEnabled: boolean;
  notes: string | null;
  userActive: boolean | null;
  roles: Array<{ id: string; slug: string; name: string }>;
  createdAt: string;
}

export interface TeamDirectoryPayload {
  employees: SerializedEmployee[];
  isAdmin: boolean;
  isSuperAdmin: boolean;
  departments: Array<{ name: string; count: number }>;
  availableUsers: Array<{ id: string; name: string; email: string; linkedEmployeeId: string | null }>;
  allRoles: Array<{ id: string; slug: string; name: string }>;
}

export async function listEmployees(): Promise<ActionResult<TeamDirectoryPayload>> {
  try {
    const ctx = await requireModule("team");
    const isAdmin = ctx.access.isAdmin;
    const isSuperAdmin = ctx.access.isSuperAdmin;

    const [employeesRaw, usersRaw, rolesRaw] = await Promise.all([
      prisma.employee.findMany({
        orderBy: [{ status: "asc" }, { fullName: "asc" }],
        select: {
          id: true,
          userId: true,
          employeeCode: true,
          fullName: true,
          email: true,
          designation: true,
          department: true,
          phone: true,
          bloodGroup: true,
          emergencyContact: true,
          avatarUrl: true,
          joinedAt: true,
          baseSalary: true,
          currency: true,
          employmentType: true,
          status: true,
          officeStart: true,
          officeEnd: true,
          attendanceEnabled: true,
          notes: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              image: true,
              isActive: true,
              userRoles: {
                select: {
                  role: { select: { id: true, slug: true, name: true } },
                },
              },
            },
          },
        },
      }),
      isAdmin
        ? prisma.user.findMany({
            where: {
              userRoles: { some: { role: { slug: { not: "client" } } } },
            },
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              email: true,
              employee: { select: { id: true } },
            },
          })
        : Promise.resolve([]),
      isAdmin
        ? prisma.role.findMany({
            where: { slug: { not: "client" } },
            orderBy: [{ isSystem: "desc" }, { name: "asc" }],
            select: { id: true, slug: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    const deptCounts = new Map<string, number>();
    const employees: SerializedEmployee[] = employeesRaw.map((e) => {
      deptCounts.set(e.department, (deptCounts.get(e.department) ?? 0) + 1);
      return {
        id: e.id,
        userId: e.userId,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        email: e.email,
        designation: e.designation,
        department: e.department,
        phone: e.phone,
        bloodGroup: e.bloodGroup,
        emergencyContact: e.emergencyContact,
        avatarUrl: e.avatarUrl ?? e.user?.image ?? null,
        joinedAt: formatDateOnlyIso(e.joinedAt),
        // RBAC Enforcement: never leak salary data to non-admin clients
        baseSalary: isAdmin ? serializeDecimal(e.baseSalary) : null,
        currency: e.currency,
        employmentType: e.employmentType,
        status: e.status,
        officeStart: e.officeStart,
        officeEnd: e.officeEnd,
        attendanceEnabled: e.attendanceEnabled,
        notes: e.notes,
        userActive: e.user ? e.user.isActive : null,
        roles: e.user ? e.user.userRoles.map((ur) => ur.role) : [],
        createdAt: e.createdAt.toISOString(),
      };
    });

    const departments = Array.from(deptCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return ok({
      employees,
      isAdmin,
      isSuperAdmin,
      departments,
      availableUsers: usersRaw.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        linkedEmployeeId: u.employee?.id ?? null,
      })),
      allRoles: rolesRaw,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load team directory");
  }
}

export async function createEmployee(
  input: z.input<typeof employeeInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = employeeInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    if (d.userId) {
      const linked = await prisma.employee.findUnique({
        where: { userId: d.userId },
        select: { id: true, fullName: true },
      });
      if (linked) {
        return fail(`Selected user account is already linked to ${linked.fullName}.`);
      }
    }

    if (d.employeeCode) {
      const codeDup = await prisma.employee.findUnique({
        where: { employeeCode: d.employeeCode },
        select: { id: true },
      });
      if (codeDup) {
        return fail(`Employee code "${d.employeeCode}" is already in use.`);
      }
    }

    const created = await prisma.employee.create({
      data: {
        userId: d.userId ?? null,
        employeeCode: d.employeeCode,
        fullName: d.fullName,
        email: d.email,
        designation: d.designation,
        department: d.department,
        phone: d.phone,
        bloodGroup: d.bloodGroup,
        emergencyContact: d.emergencyContact,
        avatarUrl: d.avatarUrl,
        joinedAt: parseIsoDateOnly(d.joinedAt),
        baseSalary: toPrismaDecimal(d.baseSalary),
        currency: d.currency.toUpperCase(),
        employmentType: d.employmentType,
        status: d.status,
        officeStart: d.officeStart,
        officeEnd: d.officeEnd,
        attendanceEnabled: d.attendanceEnabled,
        notes: d.notes,
      },
      select: { id: true },
    });

    revalidatePath("/team");
    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create employee");
  }
}

export async function updateEmployee(
  input: z.input<typeof updateEmployeeSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = updateEmployeeSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    if (d.userId) {
      const linked = await prisma.employee.findUnique({
        where: { userId: d.userId },
        select: { id: true, fullName: true },
      });
      if (linked && linked.id !== d.id) {
        return fail(`Selected user account is already linked to ${linked.fullName}.`);
      }
    }

    if (d.employeeCode) {
      const codeDup = await prisma.employee.findUnique({
        where: { employeeCode: d.employeeCode },
        select: { id: true },
      });
      if (codeDup && codeDup.id !== d.id) {
        return fail(`Employee code "${d.employeeCode}" is already in use.`);
      }
    }

    await prisma.employee.update({
      where: { id: d.id },
      data: {
        userId: d.userId ?? null,
        employeeCode: d.employeeCode,
        fullName: d.fullName,
        email: d.email,
        designation: d.designation,
        department: d.department,
        phone: d.phone,
        bloodGroup: d.bloodGroup,
        emergencyContact: d.emergencyContact,
        avatarUrl: d.avatarUrl,
        joinedAt: parseIsoDateOnly(d.joinedAt),
        baseSalary: toPrismaDecimal(d.baseSalary),
        currency: d.currency.toUpperCase(),
        employmentType: d.employmentType,
        status: d.status,
        officeStart: d.officeStart,
        officeEnd: d.officeEnd,
        attendanceEnabled: d.attendanceEnabled,
        notes: d.notes,
      },
    });

    revalidatePath("/team");
    revalidatePath("/attendance");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update employee");
  }
}

export async function toggleEmployeeStatus(
  id: string,
  status: EmployeeStatus
): Promise<ActionResult<{ id: string; status: EmployeeStatus }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = z
      .object({
        id: z.string().uuid(),
        status: z.enum(EMPLOYEE_STATUSES),
      })
      .safeParse({ id, status });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const target = await prisma.employee.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            userRoles: { select: { role: { select: { slug: true } } } },
          },
        },
      },
    });
    if (!target) return fail("Employee not found.");

    const isDisabling =
      parsed.data.status === "DISABLED" || parsed.data.status === "TERMINATED";

    if (isDisabling && target.userId) {
      if (target.userId === ctx.userId) {
        return fail("You cannot disable your own linked account.");
      }
      const targetIsSuperAdmin = Boolean(
        target.user?.userRoles.some((ur) => ur.role.slug === "super_admin")
      );
      if (targetIsSuperAdmin) {
        const otherActiveSuperAdmins = await prisma.user.count({
          where: {
            id: { not: target.userId },
            isActive: true,
            userRoles: { some: { role: { slug: "super_admin" } } },
          },
        });
        if (otherActiveSuperAdmins < 1) {
          return fail("Cannot disable the last active Super Admin account.");
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: parsed.data.id },
        data: { status: parsed.data.status },
      });

      if (target.userId && isDisabling) {
        await tx.user.update({
          where: { id: target.userId },
          data: { isActive: false },
        });
        await tx.session.deleteMany({
          where: { userId: target.userId },
        });
      }
    });

    revalidatePath("/team");
    revalidatePath("/attendance");
    revalidatePath("/settings");
    return ok(parsed.data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update employee status");
  }
}

export async function deleteEmployee(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    const ctx = await requireAdmin();
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid employee ID.");

    const target = await prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            userRoles: { select: { role: { select: { slug: true } } } },
          },
        },
      },
    });
    if (!target) return fail("Employee not found.");

    if (target.userId) {
      if (target.userId === ctx.userId) {
        return fail("You cannot delete your own linked employee profile.");
      }
      const targetIsSuperAdmin = Boolean(
        target.user?.userRoles.some((ur) => ur.role.slug === "super_admin")
      );
      if (targetIsSuperAdmin) {
        const otherActiveSuperAdmins = await prisma.user.count({
          where: {
            id: { not: target.userId },
            isActive: true,
            userRoles: { some: { role: { slug: "super_admin" } } },
          },
        });
        if (otherActiveSuperAdmins < 1) {
          return fail("Cannot delete the last active Super Admin's employee profile.");
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      if (target.userId) {
        await tx.user.update({
          where: { id: target.userId },
          data: { isActive: false },
        });
        await tx.session.deleteMany({
          where: { userId: target.userId },
        });
      }
      await tx.employee.delete({ where: { id } });
    });

    revalidatePath("/team");
    revalidatePath("/attendance");
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete employee");
  }
}

export async function assignEmployeeRoles(
  employeeId: string,
  roleIds: string[]
): Promise<ActionResult<{ updated: true }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = z
      .object({
        employeeId: z.string().uuid(),
        roleIds: z.array(z.string().uuid()),
      })
      .safeParse({ employeeId, roleIds });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const emp = await prisma.employee.findUnique({
      where: { id: parsed.data.employeeId },
      select: {
        userId: true,
        user: {
          select: {
            userRoles: { select: { role: { select: { slug: true } } } },
          },
        },
      },
    });

    if (!emp?.userId) {
      return fail("This employee is not linked to a login user account yet.");
    }

    const requestedRoles =
      parsed.data.roleIds.length > 0
        ? await prisma.role.findMany({
            where: { id: { in: parsed.data.roleIds } },
            select: { id: true, slug: true },
          })
        : [];

    const targetIsSuperAdmin = Boolean(
      emp.user?.userRoles.some((ur) => ur.role.slug === "super_admin")
    );
    const wantsSuperAdmin = requestedRoles.some((r) => r.slug === "super_admin");

    if (emp.userId === ctx.userId && targetIsSuperAdmin && !wantsSuperAdmin) {
      return fail("You cannot remove your own super_admin role.");
    }
    if (!ctx.access.isSuperAdmin && (targetIsSuperAdmin || wantsSuperAdmin)) {
      return fail("Only a Super Admin can modify super_admin role assignments.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: emp.userId as string } });
      if (requestedRoles.length > 0) {
        await tx.userRole.createMany({
          data: requestedRoles.map((r) => ({
            userId: emp.userId as string,
            roleId: r.id,
          })),
        });
      }
    });

    revalidatePath("/team");
    revalidatePath("/settings");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update employee roles");
  }
}
