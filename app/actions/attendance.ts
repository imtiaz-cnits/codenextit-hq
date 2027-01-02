"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireModule } from "@/lib/rbac";
import {
  addDaysToDateOnly,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
} from "@/lib/billing/helpers";
import { BD_TIMEZONE } from "@/lib/format";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const CLOCK_OUT_COOLDOWN_MINUTES = 30;
const DEFAULT_GRACE_MINUTES = 15;

interface DhakaTimeParts {
  dateStr: string;
  hour: number;
  minute: number;
  minutesOfDay: number;
  weekday: number; // 0 = Sun ... 5 = Fri, 6 = Sat
}

function getDhakaParts(date: Date = new Date()): DhakaTimeParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BD_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const year = get("year") || "1970";
  const month = get("month") || "01";
  const day = get("day") || "01";
  const rawHour = Number.parseInt(get("hour"), 10) || 0;
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(get("minute"), 10) || 0;
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = weekdayMap[get("weekday")] ?? 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    weekday,
  };
}

function parseHhMmToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!match) return 11 * 60;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 11 * 60;
  return h * 60 + m;
}

/**
 * Converts a YYYY-MM-DD + HH:MM pair into an exact Asia/Dhaka (+06:00) Date instance.
 */
function parseDhakaDateTime(dateStr: string, hhmm: string): Date {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) throw new Error(`Invalid time "${hhmm}" (expected HH:MM)`);
  const hh = String(Math.min(23, Math.max(0, Number.parseInt(m[1], 10)))).padStart(2, "0");
  const mm = String(Math.min(59, Math.max(0, Number.parseInt(m[2], 10)))).padStart(2, "0");
  const parsed = new Date(`${dateStr}T${hh}:${mm}:00+06:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date/time combination: ${dateStr} ${hhmm}`);
  }
  return parsed;
}

function evaluateIsLate(params: {
  clockIn: Date | null;
  department: string;
  designation: string | null;
  employeeOfficeStart: string | null;
  workspaceOfficeStart: string;
  approvedLateMinutes: number;
}): { isLate: boolean; lateByMinutes: number } {
  if (!params.clockIn) return { isLate: false, lateByMinutes: 0 };
  if (params.department === "Management" || params.designation === "Super Admin") {
    return { isLate: false, lateByMinutes: 0 };
  }

  const officeStartMins = parseHhMmToMinutes(
    params.employeeOfficeStart || params.workspaceOfficeStart
  );
  const clockInMins = getDhakaParts(params.clockIn).minutesOfDay;
  const allowedGrace = Math.max(DEFAULT_GRACE_MINUTES, params.approvedLateMinutes);
  const threshold = officeStartMins + allowedGrace;

  if (clockInMins > threshold) {
    return { isLate: true, lateByMinutes: clockInMins - officeStartMins };
  }
  return { isLate: false, lateByMinutes: 0 };
}

async function resolveCurrentEmployee(userId: string, email: string | null) {
  const byUser = await prisma.employee.findUnique({
    where: { userId },
    select: {
      id: true,
      fullName: true,
      department: true,
      designation: true,
      officeStart: true,
      officeEnd: true,
      status: true,
      attendanceEnabled: true,
    },
  });
  if (byUser) return byUser;

  if (email) {
    const byEmail = await prisma.employee.findFirst({
      where: { email: email.toLowerCase(), userId: null },
      select: {
        id: true,
        fullName: true,
        department: true,
        designation: true,
        officeStart: true,
        officeEnd: true,
        status: true,
        attendanceEnabled: true,
      },
    });
    if (byEmail) {
      await prisma.employee.update({
        where: { id: byEmail.id },
        data: { userId },
      });
      return byEmail;
    }
  }
  return null;
}

const dashboardFilterSchema = z
  .object({
    date: z.string().trim().min(8).optional(),
    rangeStart: z.string().trim().min(8).optional(),
    rangeEnd: z.string().trim().min(8).optional(),
    employeeId: z.string().uuid().optional(),
  })
  .optional();

const adminUpsertSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  employeeId: z.string().uuid("Employee is required"),
  date: z.string().trim().min(8, "Date is required"),
  clockInTime: z.string().trim().min(4, "Clock-in time is required"),
  clockOutTime: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length >= 4 ? v : null)),
  notes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const latePermissionSchema = z.object({
  employeeId: z.string().uuid().optional(),
  date: z.string().trim().min(8, "Date is required"),
  permittedMinutes: z.coerce.number().int().min(15).max(480),
  reason: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const createHolidaySchema = z.object({
  name: z.string().trim().min(1, "Holiday name is required").max(191),
  startDate: z.string().trim().min(8, "Start date is required"),
  endDate: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length >= 8 ? v : null)),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export interface SerializedAttendanceEmployee {
  id: string;
  fullName: string;
  designation: string | null;
  department: string;
  avatarUrl: string | null;
  officeStart: string | null;
  officeEnd: string | null;
  attendanceEnabled: boolean;
}

export interface SerializedAttendanceLog {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  clockInDhakaHHMM: string | null;
  clockOutDhakaHHMM: string | null;
  durationMinutes: number | null;
  isLate: boolean;
  lateByMinutes: number;
  hasLatePermission: boolean;
  notes: string | null;
}

export interface SerializedRosterItem {
  employee: SerializedAttendanceEmployee;
  log: SerializedAttendanceLog | null;
  leaveType: "NONE" | "HALF_DAY" | "FULL_DAY";
  leaveLabel: string | null;
  latePermission: {
    id: string;
    permittedMinutes: number;
    approved: boolean;
    reason: string | null;
  } | null;
  status: "PRESENT" | "LATE" | "CLOCKED_OUT" | "ON_LEAVE" | "HALF_DAY_PENDING" | "ABSENT";
}

export interface SerializedLatePermission {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  permittedMinutes: number;
  reason: string | null;
  approved: boolean;
  approvedByName: string | null;
}

export interface SerializedHoliday {
  id: string;
  date: string;
  name: string;
  description: string | null;
}

export interface AttendanceDashboardPayload {
  today: string;
  rangeStart: string;
  rangeEnd: string;
  isAdmin: boolean;
  currentEmployeeId: string | null;
  officeSettings: {
    officeStart: string;
    officeEnd: string;
    weekendDay: number;
  };
  todayHoliday: SerializedHoliday | null;
  isWeekendToday: boolean;
  myTodayRoster: SerializedRosterItem | null;
  roster: SerializedRosterItem[];
  employees: SerializedAttendanceEmployee[];
  logs: SerializedAttendanceLog[];
  latePermissions: SerializedLatePermission[];
  holidays: SerializedHoliday[];
}

export async function getAttendanceDashboard(
  filter?: z.input<typeof dashboardFilterSchema>
): Promise<ActionResult<AttendanceDashboardPayload>> {
  try {
    const ctx = await requireModule("attendance");
    const parsed = dashboardFilterSchema.safeParse(filter);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const isAdmin = ctx.access.isAdmin;
    const nowParts = getDhakaParts();
    const todayStr = parsed.data?.date || nowParts.dateStr;
    const defaultMonthStart = `${todayStr.slice(0, 7)}-01`;
    const rangeStartStr = parsed.data?.rangeStart || defaultMonthStart;
    const rangeEndStr = parsed.data?.rangeEnd || todayStr;

    const todayDate = parseIsoDateOnly(todayStr);
    const rangeStartDate = parseIsoDateOnly(rangeStartStr);
    const rangeEndDate = parseIsoDateOnly(rangeEndStr);

    const selfEmployee = await resolveCurrentEmployee(
      ctx.userId,
      ctx.session.user.email ?? null
    );

    const logEmployeeFilter = isAdmin
      ? parsed.data?.employeeId
      : selfEmployee?.id ?? "__none__";

    const [wsSetting, employeesRaw, todayLogsRaw, rangeLogsRaw, holidaysRaw, latePermsRaw, approvedLeavesRaw] =
      await Promise.all([
        prisma.workspaceSetting.findUnique({
          where: { singletonKey: "default" },
          select: { officeStart: true, officeEnd: true, weekendDay: true },
        }),
        prisma.employee.findMany({
          where: {
            status: { notIn: ["DISABLED", "TERMINATED"] },
            attendanceEnabled: true,
            ...(isAdmin ? {} : { id: selfEmployee?.id ?? "__none__" }),
          },
          orderBy: { fullName: "asc" },
          select: {
            id: true,
            fullName: true,
            designation: true,
            department: true,
            avatarUrl: true,
            officeStart: true,
            officeEnd: true,
            attendanceEnabled: true,
            user: { select: { image: true } },
          },
        }),
        prisma.attendanceLog.findMany({
          where: {
            date: todayDate,
            ...(isAdmin ? {} : { employeeId: selfEmployee?.id ?? "__none__" }),
          },
          include: {
            employee: {
              select: {
                fullName: true,
                department: true,
                designation: true,
                officeStart: true,
              },
            },
          },
        }),
        prisma.attendanceLog.findMany({
          where: {
            date: { gte: rangeStartDate, lte: rangeEndDate },
            ...(logEmployeeFilter ? { employeeId: logEmployeeFilter } : {}),
          },
          orderBy: [{ date: "desc" }, { clockIn: "desc" }],
          include: {
            employee: {
              select: {
                fullName: true,
                department: true,
                designation: true,
                officeStart: true,
              },
            },
          },
        }),
        prisma.holiday.findMany({
          orderBy: { date: "asc" },
          select: { id: true, date: true, name: true, description: true },
        }),
        prisma.latePermission.findMany({
          where: isAdmin ? {} : { employeeId: selfEmployee?.id ?? "__none__" },
          orderBy: { date: "desc" },
          take: 150,
          select: {
            id: true,
            employeeId: true,
            date: true,
            permittedMinutes: true,
            reason: true,
            approvedById: true,
            employee: { select: { fullName: true } },
            approvedBy: { select: { name: true } },
          },
        }),
        prisma.leaveRequest.findMany({
          where: {
            status: "APPROVED",
            fromDate: { lte: todayDate },
            toDate: { gte: todayDate },
          },
          select: {
            employeeId: true,
            type: true,
            isHalfDay: true,
            halfDayPeriod: true,
            startTime: true,
          },
        }),
      ]);

    const officeSettings = {
      officeStart: wsSetting?.officeStart || "11:00",
      officeEnd: wsSetting?.officeEnd || "20:00",
      weekendDay: wsSetting?.weekendDay ?? 5,
    };

    const latePermByEmpDate = new Map<
      string,
      { id: string; permittedMinutes: number; approved: boolean; reason: string | null }
    >();
    const latePermissions: SerializedLatePermission[] = latePermsRaw.map((lp) => {
      const dateIso = formatDateOnlyIso(lp.date);
      const approved = Boolean(lp.approvedById);
      latePermByEmpDate.set(`${lp.employeeId}__${dateIso}`, {
        id: lp.id,
        permittedMinutes: lp.permittedMinutes,
        approved,
        reason: lp.reason,
      });
      return {
        id: lp.id,
        employeeId: lp.employeeId,
        employeeName: lp.employee.fullName,
        date: dateIso,
        permittedMinutes: lp.permittedMinutes,
        reason: lp.reason,
        approved,
        approvedByName: lp.approvedBy?.name ?? null,
      };
    });

    const serializeLog = (row: (typeof rangeLogsRaw)[number]): SerializedAttendanceLog => {
      const dateIso = formatDateOnlyIso(row.date);
      const lp = latePermByEmpDate.get(`${row.employeeId}__${dateIso}`);
      const lateEval = evaluateIsLate({
        clockIn: row.clockIn,
        department: row.employee.department,
        designation: row.employee.designation,
        employeeOfficeStart: row.employee.officeStart,
        workspaceOfficeStart: officeSettings.officeStart,
        approvedLateMinutes: lp?.approved ? lp.permittedMinutes : 0,
      });

      const cinParts = row.clockIn ? getDhakaParts(row.clockIn) : null;
      const coutParts = row.clockOut ? getDhakaParts(row.clockOut) : null;
      const durationMinutes =
        row.clockIn && row.clockOut
          ? Math.max(0, Math.round((row.clockOut.getTime() - row.clockIn.getTime()) / 60000))
          : null;

      return {
        id: row.id,
        employeeId: row.employeeId,
        employeeName: row.employee.fullName,
        department: row.employee.department,
        date: dateIso,
        clockIn: row.clockIn?.toISOString() ?? null,
        clockOut: row.clockOut?.toISOString() ?? null,
        clockInDhakaHHMM: cinParts
          ? `${String(cinParts.hour).padStart(2, "0")}:${String(cinParts.minute).padStart(2, "0")}`
          : null,
        clockOutDhakaHHMM: coutParts
          ? `${String(coutParts.hour).padStart(2, "0")}:${String(coutParts.minute).padStart(2, "0")}`
          : null,
        durationMinutes,
        isLate: lateEval.isLate,
        lateByMinutes: lateEval.lateByMinutes,
        hasLatePermission: Boolean(lp?.approved),
        notes: row.notes,
      };
    };

    const todayLogByEmp = new Map<string, SerializedAttendanceLog>();
    for (const r of todayLogsRaw) {
      todayLogByEmp.set(r.employeeId, serializeLog(r));
    }

    const leaveByEmp = new Map<
      string,
      { leaveType: "HALF_DAY" | "FULL_DAY"; label: string }
    >();
    for (const lv of approvedLeavesRaw) {
      const nextKind = lv.isHalfDay ? "HALF_DAY" : "FULL_DAY";
      const existing = leaveByEmp.get(lv.employeeId);
      if (existing && existing.leaveType === "FULL_DAY") continue;
      const periodLabel = lv.isHalfDay
        ? lv.halfDayPeriod === "SECOND_HALF"
          ? "Half-Day (2nd Half)"
          : lv.startTime
            ? `Half-Day (from ${lv.startTime})`
            : "Half-Day (1st Half)"
        : `${lv.type} Leave`;
      leaveByEmp.set(lv.employeeId, { leaveType: nextKind, label: periodLabel });
    }

    const employees: SerializedAttendanceEmployee[] = employeesRaw.map((e) => ({
      id: e.id,
      fullName: e.fullName,
      designation: e.designation,
      department: e.department,
      avatarUrl: e.avatarUrl ?? e.user?.image ?? null,
      officeStart: e.officeStart,
      officeEnd: e.officeEnd,
      attendanceEnabled: e.attendanceEnabled,
    }));

    const roster: SerializedRosterItem[] = employees.map((emp) => {
      const log = todayLogByEmp.get(emp.id) ?? null;
      const lv = leaveByEmp.get(emp.id) ?? null;
      const lp = latePermByEmpDate.get(`${emp.id}__${todayStr}`) ?? null;

      let status: SerializedRosterItem["status"] = "ABSENT";
      if (log?.clockOut) status = "CLOCKED_OUT";
      else if (log?.clockIn) status = log.isLate ? "LATE" : "PRESENT";
      else if (lv?.leaveType === "FULL_DAY") status = "ON_LEAVE";
      else if (lv?.leaveType === "HALF_DAY") status = "HALF_DAY_PENDING";

      return {
        employee: emp,
        log,
        leaveType: lv?.leaveType ?? "NONE",
        leaveLabel: lv?.label ?? null,
        latePermission: lp,
        status,
      };
    });

    const holidays: SerializedHoliday[] = holidaysRaw.map((h) => ({
      id: h.id,
      date: formatDateOnlyIso(h.date),
      name: h.name,
      description: h.description,
    }));

    const todayHoliday = holidays.find((h) => h.date === todayStr) ?? null;
    const isWeekendToday = todayDate.getUTCDay() === officeSettings.weekendDay;
    const myTodayRoster = selfEmployee
      ? roster.find((r) => r.employee.id === selfEmployee.id) ?? null
      : null;

    return ok({
      today: todayStr,
      rangeStart: rangeStartStr,
      rangeEnd: rangeEndStr,
      isAdmin,
      currentEmployeeId: selfEmployee?.id ?? null,
      officeSettings,
      todayHoliday,
      isWeekendToday,
      myTodayRoster,
      roster,
      employees,
      logs: rangeLogsRaw.map(serializeLog),
      latePermissions,
      holidays,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load attendance dashboard");
  }
}

export async function clockIn(input?: {
  employeeId?: string;
  deviceId?: string;
  overrideHoliday?: boolean;
}): Promise<ActionResult<{ id: string; isLate: boolean; clockIn: string }>> {
  try {
    const ctx = await requireModule("attendance");
    const selfEmp = await resolveCurrentEmployee(ctx.userId, ctx.session.user.email ?? null);
    let emp = selfEmp;
    let isTargetSelf = true;

    if (input?.employeeId && input.employeeId !== selfEmp?.id) {
      if (!ctx.access.isAdmin) {
        return fail("Only admins can clock in for other employees.");
      }
      if (!z.string().uuid().safeParse(input.employeeId).success) {
        return fail("Invalid employee ID.");
      }
      emp = await prisma.employee.findUnique({
        where: { id: input.employeeId },
        select: {
          id: true,
          fullName: true,
          status: true,
          attendanceEnabled: true,
          department: true,
          designation: true,
          officeStart: true,
          officeEnd: true,
        },
      });
      isTargetSelf = false;
    }

    if (!emp) {
      return fail(
        isTargetSelf
          ? "No active employee profile is linked to your account."
          : "Selected employee profile was not found."
      );
    }
    if (emp.status === "DISABLED" || emp.status === "TERMINATED" || !emp.attendanceEnabled) {
      return fail(
        isTargetSelf
          ? "Attendance tracking is disabled for your employee profile."
          : "Attendance tracking is disabled for this employee."
      );
    }

    const now = new Date();
    const dhakaNow = getDhakaParts(now);
    const todayDate = parseIsoDateOnly(dhakaNow.dateStr);

    const [existingLog, wsSetting, todayHoliday, todayLeaves, latePerm] = await Promise.all([
      prisma.attendanceLog.findFirst({
        where: { employeeId: emp.id, date: todayDate },
        select: { id: true, clockIn: true, clockOut: true },
      }),
      prisma.workspaceSetting.findUnique({
        where: { singletonKey: "default" },
        select: { officeStart: true, weekendDay: true },
      }),
      prisma.holiday.findFirst({
        where: { date: todayDate },
        select: { name: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          employeeId: emp.id,
          status: "APPROVED",
          fromDate: { lte: todayDate },
          toDate: { gte: todayDate },
        },
        select: { isHalfDay: true, type: true },
      }),
      prisma.latePermission.findUnique({
        where: { employeeId_date: { employeeId: emp.id, date: todayDate } },
        select: { permittedMinutes: true, approvedById: true },
      }),
    ]);

    if (existingLog?.clockIn) {
      return fail(
        isTargetSelf
          ? "You have already clocked in today."
          : "This employee has already clocked in today."
      );
    }

    // FIX: Only block clock-in on approved FULL-DAY leave; explicitly ALLOW HALF-DAY leaves
    const hasFullDayLeave = todayLeaves.some((l) => !l.isHalfDay);
    if (hasFullDayLeave) {
      return fail(
        isTargetSelf
          ? "You have an approved full-day leave today. Clock-in is blocked."
          : "This employee has an approved full-day leave today. Clock-in is blocked."
      );
    }

    const isWeekend = dhakaNow.weekday === (wsSetting?.weekendDay ?? 5);
    if ((todayHoliday || isWeekend) && !input?.overrideHoliday) {
      return fail(
        todayHoliday
          ? `Today is a company holiday (${todayHoliday.name}). Enable holiday override to clock in.`
          : "Today is the weekly holiday. Enable holiday override to clock in."
      );
    }

    const lateEval = evaluateIsLate({
      clockIn: now,
      department: emp.department,
      designation: emp.designation,
      employeeOfficeStart: emp.officeStart,
      workspaceOfficeStart: wsSetting?.officeStart || "11:00",
      approvedLateMinutes: latePerm?.approvedById ? latePerm.permittedMinutes : 0,
    });

    const created = existingLog
      ? await prisma.attendanceLog.update({
          where: { id: existingLog.id },
          data: {
            clockIn: now,
            deviceId: input?.deviceId?.slice(0, 128) ?? null,
          },
          select: { id: true },
        })
      : await prisma.attendanceLog.create({
          data: {
            employeeId: emp.id,
            date: todayDate,
            clockIn: now,
            deviceId: input?.deviceId?.slice(0, 128) ?? null,
          },
          select: { id: true },
        });

    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return ok({ id: created.id, isLate: lateEval.isLate, clockIn: now.toISOString() });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to clock in");
  }
}

export async function clockOut(input?: {
  employeeId?: string;
}): Promise<ActionResult<{ id: string; clockOut: string; durationMinutes: number }>> {
  try {
    const ctx = await requireModule("attendance");
    const selfEmp = await resolveCurrentEmployee(ctx.userId, ctx.session.user.email ?? null);
    let empId = selfEmp?.id ?? null;
    let isTargetSelf = true;

    if (input?.employeeId && input.employeeId !== selfEmp?.id) {
      if (!ctx.access.isAdmin) {
        return fail("Only admins can clock out for other employees.");
      }
      if (!z.string().uuid().safeParse(input.employeeId).success) {
        return fail("Invalid employee ID.");
      }
      const target = await prisma.employee.findUnique({
        where: { id: input.employeeId },
        select: { id: true },
      });
      if (!target) return fail("Selected employee profile was not found.");
      empId = target.id;
      isTargetSelf = false;
    }

    if (!empId) return fail("No employee profile linked to your account.");

    const now = new Date();
    const todayDate = parseIsoDateOnly(getDhakaTodayIso(now));

    const log = await prisma.attendanceLog.findFirst({
      where: { employeeId: empId, date: todayDate },
      select: { id: true, clockIn: true, clockOut: true },
    });

    if (!log?.clockIn) {
      return fail(
        isTargetSelf
          ? "You must clock in before clocking out."
          : "This employee must clock in before clocking out."
      );
    }
    if (log.clockOut) {
      return fail(
        isTargetSelf
          ? "You have already clocked out today."
          : "This employee has already clocked out today."
      );
    }

    const elapsedMs = now.getTime() - log.clockIn.getTime();
    const cooldownMs = CLOCK_OUT_COOLDOWN_MINUTES * 60 * 1000;
    if (elapsedMs < cooldownMs) {
      const remainingMin = Math.ceil((cooldownMs - elapsedMs) / 60000);
      return fail(
        `Clock-out is locked for ${remainingMin} more minute${remainingMin === 1 ? "" : "s"} (30-min cooldown).`
      );
    }

    await prisma.attendanceLog.update({
      where: { id: log.id },
      data: { clockOut: now },
    });

    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return ok({
      id: log.id,
      clockOut: now.toISOString(),
      durationMinutes: Math.max(0, Math.round(elapsedMs / 60000)),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to clock out");
  }
}

export async function adminUpsertAttendanceLog(
  input: z.input<typeof adminUpsertSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = adminUpsertSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const dateOnly = parseIsoDateOnly(d.date);
    const clockInDate = parseDhakaDateTime(d.date, d.clockInTime);
    const clockOutDate = d.clockOutTime ? parseDhakaDateTime(d.date, d.clockOutTime) : null;

    if (clockOutDate && clockOutDate.getTime() < clockInDate.getTime()) {
      return fail("Clock-out time cannot be earlier than clock-in time.");
    }

    if (d.id) {
      await prisma.attendanceLog.update({
        where: { id: d.id },
        data: {
          employeeId: d.employeeId,
          date: dateOnly,
          clockIn: clockInDate,
          clockOut: clockOutDate,
          notes: d.notes,
        },
      });
      revalidatePath("/attendance");
      return ok({ id: d.id });
    }

    const existing = await prisma.attendanceLog.findFirst({
      where: { employeeId: d.employeeId, date: dateOnly },
      select: { id: true },
    });

    const saved = existing
      ? await prisma.attendanceLog.update({
          where: { id: existing.id },
          data: { clockIn: clockInDate, clockOut: clockOutDate, notes: d.notes },
          select: { id: true },
        })
      : await prisma.attendanceLog.create({
          data: {
            employeeId: d.employeeId,
            date: dateOnly,
            clockIn: clockInDate,
            clockOut: clockOutDate,
            notes: d.notes,
          },
          select: { id: true },
        });

    revalidatePath("/attendance");
    return ok(saved);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to save attendance log");
  }
}

export async function adminDeleteAttendanceLog(
  id: string
): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireAdmin();
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid attendance log ID.");

    await prisma.attendanceLog.delete({ where: { id } });
    revalidatePath("/attendance");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete attendance log");
  }
}

export async function requestLatePermission(
  input: z.input<typeof latePermissionSchema>
): Promise<ActionResult<{ id: string; approved: boolean }>> {
  try {
    const ctx = await requireModule("attendance");
    const parsed = latePermissionSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    let targetEmpId = d.employeeId;

    if (!ctx.access.isAdmin || !targetEmpId) {
      const selfEmp = await resolveCurrentEmployee(ctx.userId, ctx.session.user.email ?? null);
      if (!selfEmp) return fail("No employee profile linked to your account.");
      targetEmpId = selfEmp.id;
    }

    const dateOnly = parseIsoDateOnly(d.date);
    const approvedById = ctx.access.isAdmin ? ctx.userId : null;

    if (!ctx.access.isAdmin) {
      const existingPerm = await prisma.latePermission.findUnique({
        where: { employeeId_date: { employeeId: targetEmpId, date: dateOnly } },
        select: { approvedById: true },
      });
      if (existingPerm?.approvedById) {
        return fail(
          "An approved late permission already exists for this date and cannot be overwritten."
        );
      }
    }

    const saved = await prisma.latePermission.upsert({
      where: { employeeId_date: { employeeId: targetEmpId, date: dateOnly } },
      update: {
        permittedMinutes: d.permittedMinutes,
        reason: d.reason,
        approvedById,
      },
      create: {
        employeeId: targetEmpId,
        date: dateOnly,
        permittedMinutes: d.permittedMinutes,
        reason: d.reason,
        approvedById,
      },
      select: { id: true, approvedById: true },
    });

    revalidatePath("/attendance");
    return ok({ id: saved.id, approved: Boolean(saved.approvedById) });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to submit late permission");
  }
}

export async function reviewLatePermission(
  id: string,
  decision: "approve" | "reject"
): Promise<ActionResult<{ updated: true }>> {
  try {
    const ctx = await requireAdmin();
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid permission ID.");

    if (decision === "approve") {
      await prisma.latePermission.update({
        where: { id },
        data: { approvedById: ctx.userId },
      });
    } else {
      await prisma.latePermission.delete({ where: { id } });
    }

    revalidatePath("/attendance");
    return ok({ updated: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to review late permission");
  }
}

export async function createHoliday(
  input: z.input<typeof createHolidaySchema>
): Promise<ActionResult<{ createdCount: number }>> {
  try {
    await requireAdmin();
    const parsed = createHolidaySchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const start = parseIsoDateOnly(parsed.data.startDate);
    const end = parsed.data.endDate ? parseIsoDateOnly(parsed.data.endDate) : start;
    if (end.getTime() < start.getTime()) {
      return fail("End date cannot be earlier than start date.");
    }

    const dates: Date[] = [];
    let cursor = start;
    let guard = 0;
    while (cursor.getTime() <= end.getTime() && guard < 31) {
      dates.push(cursor);
      cursor = addDaysToDateOnly(cursor, 1);
      guard += 1;
    }

    await prisma.holiday.createMany({
      data: dates.map((dt) => ({
        date: dt,
        name: parsed.data.name,
        description: parsed.data.description,
      })),
    });

    revalidatePath("/attendance");
    return ok({ createdCount: dates.length });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create holiday");
  }
}

export async function deleteHoliday(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireAdmin();
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid holiday ID.");

    await prisma.holiday.delete({ where: { id } });
    revalidatePath("/attendance");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete holiday");
  }
}
