"use server";

import { revalidatePath } from "next/cache";
import type { HalfDayPeriod, LeaveStatus, LeaveType, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireModule } from "@/lib/rbac";
import {
  diffCalendarDays,
  formatDateOnlyIso,
  parseIsoDateOnly,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const LEAVE_TYPES = ["SICK", "CASUAL", "ANNUAL", "UNPAID"] as const;
const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
const HALF_DAY_PERIODS = ["FIRST_HALF", "SECOND_HALF"] as const;

const listLeaveFilterSchema = z
  .object({
    status: z.enum(LEAVE_STATUSES).optional(),
    employeeId: z.string().uuid().optional(),
    startDate: z.string().trim().min(8).optional(),
    endDate: z.string().trim().min(8).optional(),
  })
  .optional();

const submitLeaveSchema = z.object({
  employeeId: z.string().uuid().optional(),
  type: z.enum(LEAVE_TYPES),
  fromDate: z.string().trim().min(8, "From date is required"),
  toDate: z.string().trim().min(8, "To date is required"),
  isHalfDay: z.boolean().default(false),
  halfDayPeriod: z.enum(HALF_DAY_PERIODS).optional().nullable(),
  startTime: z
    .string()
    .trim()
    .max(16)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  reason: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const reviewLeaveSchema = z.object({
  id: z.string().uuid("Invalid leave request ID"),
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export interface SerializedLeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeDepartment: string;
  employeeAvatarUrl: string | null;
  type: LeaveType;
  fromDate: string;
  toDate: string;
  days: number; // True sum: 0.5 for half-day, inclusive calendar days for full-day
  isHalfDay: boolean;
  halfDayPeriod: HalfDayPeriod | null;
  startTime: string | null;
  reason: string | null;
  status: LeaveStatus;
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface LeaveDashboardPayload {
  isAdmin: boolean;
  currentEmployeeId: string | null;
  leaves: SerializedLeaveRequest[];
  teamApprovedCalendar: SerializedLeaveRequest[];
  employees: Array<{ id: string; fullName: string; department: string }>;
}

function computeLeaveDays(fromDate: Date, toDate: Date, isHalfDay: boolean): number {
  if (isHalfDay) return 0.5;
  const delta = diffCalendarDays(toDate, fromDate);
  return Math.max(1, delta + 1);
}

async function resolveSelfEmployeeId(userId: string, email: string | null): Promise<string | null> {
  const byUser = await prisma.employee.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (byUser) return byUser.id;
  if (email) {
    const byEmail = await prisma.employee.findFirst({
      where: { email: email.toLowerCase(), userId: null },
      select: { id: true },
    });
    if (byEmail) {
      await prisma.employee.update({ where: { id: byEmail.id }, data: { userId } });
      return byEmail.id;
    }
  }
  return null;
}

export async function listLeaveRequests(
  filter?: z.input<typeof listLeaveFilterSchema>
): Promise<ActionResult<LeaveDashboardPayload>> {
  try {
    const ctx = await requireModule("leave");
    const parsed = listLeaveFilterSchema.safeParse(filter);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const isAdmin = ctx.access.isAdmin;
    const selfEmployeeId = await resolveSelfEmployeeId(
      ctx.userId,
      ctx.session.user.email ?? null
    );

    const f = parsed.data;
    const where: Prisma.LeaveRequestWhereInput = {};
    if (f?.status) where.status = f.status;
    if (f?.startDate) where.toDate = { gte: parseIsoDateOnly(f.startDate) };
    if (f?.endDate) where.fromDate = { lte: parseIsoDateOnly(f.endDate) };

    if (isAdmin) {
      if (f?.employeeId) where.employeeId = f.employeeId;
    } else {
      where.employeeId = selfEmployeeId ?? "__none__";
    }

    const leaveSelect = {
      id: true,
      employeeId: true,
      type: true,
      fromDate: true,
      toDate: true,
      isHalfDay: true,
      halfDayPeriod: true,
      startTime: true,
      reason: true,
      status: true,
      approvedAt: true,
      createdAt: true,
      employee: {
        select: {
          fullName: true,
          department: true,
          avatarUrl: true,
          user: { select: { image: true } },
        },
      },
      approvedBy: { select: { name: true } },
    } as const;

    const [leavesRaw, teamApprovedRaw, employeesRaw] = await Promise.all([
      prisma.leaveRequest.findMany({
        where,
        orderBy: [{ fromDate: "desc" }, { createdAt: "desc" }],
        select: leaveSelect,
      }),
      prisma.leaveRequest.findMany({
        where: { status: "APPROVED" },
        orderBy: { fromDate: "desc" },
        take: 300,
        select: leaveSelect,
      }),
      prisma.employee.findMany({
        where: { status: { notIn: ["DISABLED", "TERMINATED"] } },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, department: true },
      }),
    ]);

    const serialize = (row: (typeof leavesRaw)[number]): SerializedLeaveRequest => ({
      id: row.id,
      employeeId: row.employeeId,
      employeeName: row.employee.fullName,
      employeeDepartment: row.employee.department,
      employeeAvatarUrl: row.employee.avatarUrl ?? row.employee.user?.image ?? null,
      type: row.type,
      fromDate: formatDateOnlyIso(row.fromDate),
      toDate: formatDateOnlyIso(row.toDate),
      days: computeLeaveDays(row.fromDate, row.toDate, row.isHalfDay),
      isHalfDay: row.isHalfDay,
      halfDayPeriod: row.halfDayPeriod,
      startTime: row.startTime,
      reason: row.reason,
      status: row.status,
      approvedByName: row.approvedBy?.name ?? null,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    });

    return ok({
      isAdmin,
      currentEmployeeId: selfEmployeeId,
      leaves: leavesRaw.map(serialize),
      teamApprovedCalendar: teamApprovedRaw.map((row) => {
        const dto = serialize(row);
        if (!isAdmin && row.employeeId !== selfEmployeeId) {
          dto.reason = null;
        }
        return dto;
      }),
      employees: employeesRaw,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load leave requests");
  }
}

export async function submitLeaveRequest(
  input: z.input<typeof submitLeaveSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireModule("leave");
    const parsed = submitLeaveSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    let targetEmpId = d.employeeId;
    if (!ctx.access.isAdmin || !targetEmpId) {
      const selfId = await resolveSelfEmployeeId(ctx.userId, ctx.session.user.email ?? null);
      if (!selfId) return fail("No active employee profile is linked to your account.");
      targetEmpId = selfId;
    }

    const fromDate = parseIsoDateOnly(d.fromDate);
    const toDate = d.isHalfDay ? fromDate : parseIsoDateOnly(d.toDate);
    if (toDate.getTime() < fromDate.getTime()) {
      return fail("End date cannot be earlier than start date.");
    }

    const [created, empInfo, adminUsers] = await Promise.all([
      prisma.leaveRequest.create({
        data: {
          employeeId: targetEmpId,
          type: d.type,
          fromDate,
          toDate,
          isHalfDay: d.isHalfDay,
          halfDayPeriod: d.isHalfDay ? d.halfDayPeriod ?? "FIRST_HALF" : null,
          startTime: d.isHalfDay ? d.startTime : null,
          reason: d.reason,
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.employee.findUnique({
        where: { id: targetEmpId },
        select: { fullName: true },
      }),
      prisma.userRole.findMany({
        where: { role: { slug: { in: ["super_admin", "admin"] } } },
        select: { userId: true },
      }),
    ]);

    const uniqueAdminIds = Array.from(
      new Set(adminUsers.map((a) => a.userId).filter((uid) => uid !== ctx.userId))
    );
    if (uniqueAdminIds.length > 0) {
      const days = computeLeaveDays(fromDate, toDate, d.isHalfDay);
      await prisma.notification.createMany({
        data: uniqueAdminIds.map((uid) => ({
          userId: uid,
          title: "New Leave Request",
          body: `${empInfo?.fullName ?? "A team member"} requested ${days} day(s) of ${d.type} leave (${d.fromDate}).`,
          type: "info",
          link: "/leave",
        })),
      });
    }

    revalidatePath("/leave");
    revalidatePath("/attendance");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to submit leave request");
  }
}

export async function reviewLeaveRequest(
  input: z.input<typeof reviewLeaveSchema>
): Promise<ActionResult<{ id: string; status: LeaveStatus }>> {
  try {
    const ctx = await requireAdmin();
    const parsed = reviewLeaveSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { id, status, reviewNote } = parsed.data;
    const existing = await prisma.leaveRequest.findUnique({
      where: { id },
      select: {
        id: true,
        reason: true,
        type: true,
        fromDate: true,
        employee: { select: { userId: true, fullName: true } },
      },
    });
    if (!existing) return fail("Leave request not found.");

    const updatedReason = reviewNote
      ? [existing.reason?.trim(), `[Review Note: ${reviewNote}]`].filter(Boolean).join("\n")
      : existing.reason;

    await prisma.leaveRequest.update({
      where: { id },
      data: {
        status,
        approvedById: ctx.userId,
        approvedAt: new Date(),
        reason: updatedReason,
      },
    });

    if (existing.employee.userId) {
      await prisma.notification.create({
        data: {
          userId: existing.employee.userId,
          title: `Leave Request ${status === "APPROVED" ? "Approved" : "Rejected"}`,
          body: `Your ${existing.type} leave starting ${formatDateOnlyIso(existing.fromDate)} was ${status.toLowerCase()}.${reviewNote ? ` Note: ${reviewNote}` : ""}`,
          type: status === "APPROVED" ? "success" : "warning",
          link: "/leave",
        },
      });
    }

    revalidatePath("/leave");
    revalidatePath("/attendance");
    return ok({ id, status });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to review leave request");
  }
}

export async function cancelLeaveRequest(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    const ctx = await requireModule("leave");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid leave request ID.");

    const existing = await prisma.leaveRequest.findUnique({
      where: { id },
      select: { id: true, status: true, employee: { select: { userId: true } } },
    });
    if (!existing) return fail("Leave request not found.");

    if (!ctx.access.isAdmin) {
      if (existing.employee.userId !== ctx.userId) {
        return fail("You can only cancel your own leave requests.");
      }
      if (existing.status !== "PENDING") {
        return fail("Only pending leave requests can be cancelled.");
      }
    }

    await prisma.leaveRequest.delete({ where: { id } });

    revalidatePath("/leave");
    revalidatePath("/attendance");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to cancel leave request");
  }
}
