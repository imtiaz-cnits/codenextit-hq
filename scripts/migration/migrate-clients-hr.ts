import type {
  EmployeeStatus,
  EmploymentType,
  HalfDayPeriod,
  LeaveStatus,
  LeaveType,
  SalarySheetStatus,
} from "@prisma/client";
import {
  addWarning,
  asBoolean,
  asClippedString,
  asDate,
  asDateOnly,
  asDecimal,
  asJsonValue,
  asNullableString,
  asNumber,
  asUuid,
  fetchAllRows,
  normalizeEnum,
  recordStat,
} from "./utils";
import type { MigrationContext } from "./types";

const EMPLOYMENT_TYPES: readonly EmploymentType[] = [
  "FULL_TIME",
  "PART_TIME",
  "CONTRACTOR",
  "INTERN",
];
const EMPLOYMENT_TYPE_ALIASES: Record<string, EmploymentType> = {
  "full-time": "FULL_TIME",
  "full time": "FULL_TIME",
  fulltime: "FULL_TIME",
  "part-time": "PART_TIME",
  "part time": "PART_TIME",
  parttime: "PART_TIME",
  contract: "CONTRACTOR",
  freelance: "CONTRACTOR",
  internship: "INTERN",
};

const EMPLOYEE_STATUSES: readonly EmployeeStatus[] = [
  "ACTIVE",
  "ON_LEAVE",
  "DISABLED",
  "TERMINATED",
];
const EMPLOYEE_STATUS_ALIASES: Record<string, EmployeeStatus> = {
  "on-leave": "ON_LEAVE",
  "on leave": "ON_LEAVE",
  inactive: "DISABLED",
  suspended: "DISABLED",
  resigned: "TERMINATED",
  left: "TERMINATED",
};

const LEAVE_TYPES: readonly LeaveType[] = ["SICK", "CASUAL", "ANNUAL", "UNPAID"];
const LEAVE_STATUSES: readonly LeaveStatus[] = ["PENDING", "APPROVED", "REJECTED"];
const HALF_DAY_PERIODS: readonly HalfDayPeriod[] = ["FIRST_HALF", "SECOND_HALF"];
const HALF_DAY_ALIASES: Record<string, HalfDayPeriod> = {
  first: "FIRST_HALF",
  morning: "FIRST_HALF",
  am: "FIRST_HALF",
  "1st": "FIRST_HALF",
  second: "SECOND_HALF",
  afternoon: "SECOND_HALF",
  pm: "SECOND_HALF",
  "2nd": "SECOND_HALF",
};

const SALARY_STATUSES: readonly SalarySheetStatus[] = ["DRAFT", "APPROVED", "PAID"];

function guardFk(id: string | null, known: Set<string>): string | null {
  return id && known.has(id) ? id : null;
}

/**
 * Migrates Supabase `clients` rows where `is_vault_folder !== true` into MySQL `Client`,
 * buffers `is_vault_folder === true` rows for `migrateVault`, and backfills `User.clientId`.
 */
export async function migrateClients(ctx: MigrationContext): Promise<void> {
  const res = await fetchAllRows(ctx.supabase, "clients", "created_at");
  if (res.error) {
    addWarning(ctx, `clients read error: ${res.error}`);
  }

  let upserted = 0;
  let skipped = 0;
  let vaultFolderSplitCount = 0;

  for (const row of res.rows) {
    const id = asUuid(row.id);
    if (!id) {
      skipped += 1;
      continue;
    }

    // Always index every row from Supabase `clients` so Vault can resolve mixed references
    ctx.supabaseClientsById.set(id, row);

    if (asBoolean(row.is_vault_folder, false)) {
      ctx.supabaseVaultFolderRows.push(row);
      vaultFolderSplitCount += 1;
      continue;
    }

    const companyName = asClippedString(row.company_name ?? row.name, "Unnamed Company", 191);
    const contactPerson = asNullableString(row.contact_person, 191);
    const name = asClippedString(contactPerson ?? row.name ?? companyName, companyName, 191);
    const createdById = guardFk(asUuid(row.created_by), ctx.userIds);
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      name,
      companyName,
      contactPerson,
      email: asNullableString(row.email, 191),
      phone: asNullableString(row.phone, 50),
      whatsapp: asNullableString(row.whatsapp, 50),
      address: asNullableString(row.address),
      vatBin: asNullableString(row.vat_bin, 100),
      website: asNullableString(row.website, 255),
      industry: asNullableString(row.industry, 100),
      source: asNullableString(row.source, 80),
      billingModel: asNullableString(row.billing_model, 80),
      category: asNullableString(row.category, 80),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      ltv: asDecimal(row.ltv, 0),
      status: asClippedString(row.status, "active", 32).toLowerCase(),
      notes: asNullableString(row.notes),
      createdById,
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.client.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.clientIds.add(id);
    upserted += 1;
  }

  // Link portal users -> Client.id now that clients exist
  let linkedUsers = 0;
  for (const link of ctx.pendingUserClientLinks) {
    if (!ctx.userIds.has(link.userId)) continue;
    if (!ctx.clientIds.has(link.clientId)) {
      addWarning(
        ctx,
        `User ${link.userId} references client_id ${link.clientId} which is not a non-vault Client; left User.clientId null.`
      );
      continue;
    }
    if (!ctx.options.dryRun) {
      await ctx.prisma.user.update({
        where: { id: link.userId },
        data: { clientId: link.clientId },
      });
    }
    linkedUsers += 1;
  }

  const notes: string[] = [];
  if (vaultFolderSplitCount > 0) notes.push(`split ${vaultFolderSplitCount} vault folders`);
  if (linkedUsers > 0) notes.push(`linked ${linkedUsers} portal user(s)`);

  recordStat(ctx, {
    table: "clients",
    sourceRows: res.rows.length - vaultFolderSplitCount,
    upserted,
    skipped,
    note: notes.join("; ") || undefined,
  });
}

/**
 * Migrates HR tables concurrently fetched from Supabase:
 * employees, company_holidays -> Holiday, attendance -> AttendanceLog,
 * late_permissions -> LatePermission, leave_requests -> LeaveRequest,
 * salary_sheets -> SalarySheet (skipping deprecated singular `salary_sheet`).
 */
export async function migrateHr(ctx: MigrationContext): Promise<void> {
  const [
    employeesRes,
    holidaysRes,
    attendanceRes,
    latePermsRes,
    leavesRes,
    salaryRes,
    existingEmployees,
  ] = await Promise.all([
    fetchAllRows(ctx.supabase, "employees", "created_at"),
    fetchAllRows(ctx.supabase, "company_holidays", "date"),
    fetchAllRows(ctx.supabase, "attendance", "date"),
    fetchAllRows(ctx.supabase, "late_permissions", "date"),
    fetchAllRows(ctx.supabase, "leave_requests", "created_at"),
    fetchAllRows(ctx.supabase, "salary_sheets", "month"),
    ctx.prisma.employee.findMany({
      select: { id: true, userId: true, employeeCode: true },
    }),
  ]);

  for (const [label, res] of [
    ["employees", employeesRes],
    ["company_holidays", holidaysRes],
    ["attendance", attendanceRes],
    ["late_permissions", latePermsRes],
    ["leave_requests", leavesRes],
    ["salary_sheets", salaryRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  // Track unique constraints (`userId`, `employeeCode`) across existing + incoming rows
  const userIdOwner = new Map<string, string>();
  const codeOwner = new Map<string, string>();
  for (const e of existingEmployees) {
    if (e.userId) userIdOwner.set(e.userId, e.id);
    if (e.employeeCode) codeOwner.set(e.employeeCode, e.id);
  }

  // 1. Employees
  let empUpserted = 0;
  let empSkipped = 0;
  for (const row of employeesRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      empSkipped += 1;
      continue;
    }

    let userId = guardFk(asUuid(row.profile_id ?? row.user_id), ctx.userIds);
    if (userId) {
      const owner = userIdOwner.get(userId);
      if (owner && owner !== id) {
        addWarning(
          ctx,
          `employees ${id} shares userId ${userId} with employee ${owner}; cleared duplicate userId.`
        );
        userId = null;
      } else {
        userIdOwner.set(userId, id);
      }
    }

    let employeeCode = asNullableString(row.employee_code, 64);
    if (employeeCode) {
      const owner = codeOwner.get(employeeCode);
      if (owner && owner !== id) {
        addWarning(
          ctx,
          `employees ${id} shares employee_code "${employeeCode}" with employee ${owner}; cleared duplicate code.`
        );
        employeeCode = null;
      } else {
        codeOwner.set(employeeCode, id);
      }
    }

    const joinedAt =
      asDateOnly(row.joined_at ?? row.joining_date ?? row.created_at) ??
      new Date("2025-01-01T00:00:00.000Z");
    const createdAt = asDate(row.created_at) ?? joinedAt;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      userId,
      employeeCode,
      fullName: asClippedString(row.full_name ?? row.name, "Unnamed Employee", 191),
      email: asNullableString(row.email, 191),
      designation: asNullableString(row.designation, 120),
      department: asClippedString(row.department, "Engineering", 100),
      phone: asNullableString(row.phone, 50),
      bloodGroup: asNullableString(row.blood_group, 16),
      emergencyContact: asNullableString(row.emergency_contact, 191),
      avatarUrl: asNullableString(row.avatar_url),
      joinedAt,
      baseSalary: asDecimal(row.base_salary, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      employmentType: normalizeEnum(
        row.employment_type,
        EMPLOYMENT_TYPES,
        "FULL_TIME",
        EMPLOYMENT_TYPE_ALIASES
      ),
      status: normalizeEnum(row.status, EMPLOYEE_STATUSES, "ACTIVE", EMPLOYEE_STATUS_ALIASES),
      officeStart: asNullableString(row.office_start, 16),
      officeEnd: asNullableString(row.office_end, 16),
      registeredDeviceId: asNullableString(row.registered_device_id, 128),
      attendanceEnabled: asBoolean(row.attendance_enabled, true),
      notes: asNullableString(row.notes),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.employee.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.employeeIds.add(id);
    empUpserted += 1;
  }
  recordStat(ctx, {
    table: "employees",
    sourceRows: employeesRes.rows.length,
    upserted: empUpserted,
    skipped: empSkipped,
  });

  // 2. Holidays (`company_holidays`)
  let holUpserted = 0;
  let holSkipped = 0;
  for (const row of holidaysRes.rows) {
    const id = asUuid(row.id);
    const date = asDateOnly(row.date);
    if (!id || !date) {
      holSkipped += 1;
      continue;
    }
    const payload = {
      date,
      name: asClippedString(row.name ?? row.title, "Holiday", 191),
      description: asNullableString(row.description),
    };
    if (!ctx.options.dryRun) {
      await ctx.prisma.holiday.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    holUpserted += 1;
  }
  recordStat(ctx, {
    table: "holidays",
    sourceRows: holidaysRes.rows.length,
    upserted: holUpserted,
    skipped: holSkipped,
    note: holidaysRes.missing ? "source table not found" : undefined,
  });

  // 3. Attendance Logs (`attendance`)
  let attUpserted = 0;
  let attSkipped = 0;
  for (const row of attendanceRes.rows) {
    const id = asUuid(row.id);
    const employeeId = asUuid(row.employee_id);
    const date = asDateOnly(row.date);
    if (!id || !employeeId || !date || !ctx.employeeIds.has(employeeId)) {
      attSkipped += 1;
      if (employeeId && !ctx.employeeIds.has(employeeId)) {
        addWarning(ctx, `attendance ${id ?? "unknown"} orphan employee_id ${employeeId} skipped`);
      }
      continue;
    }

    const createdAt = asDate(row.created_at) ?? date;
    const updatedAt = asDate(row.updated_at) ?? createdAt;
    const payload = {
      employeeId,
      date,
      clockIn: asDate(row.clock_in),
      clockOut: asDate(row.clock_out),
      deviceId: asNullableString(row.device_id, 128),
      ipAddress: asNullableString(row.ip_address, 64),
      notes: asNullableString(row.notes),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.attendanceLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }
    attUpserted += 1;
  }
  recordStat(ctx, {
    table: "attendance_logs",
    sourceRows: attendanceRes.rows.length,
    upserted: attUpserted,
    skipped: attSkipped,
  });

  // 4. Late Permissions (`late_permissions`, unique on [employeeId, date])
  let lpUpserted = 0;
  let lpSkipped = 0;
  for (const row of latePermsRes.rows) {
    const id = asUuid(row.id);
    const employeeId = asUuid(row.employee_id);
    const date = asDateOnly(row.date);
    if (!employeeId || !date || !ctx.employeeIds.has(employeeId)) {
      lpSkipped += 1;
      continue;
    }

    const approvedById = guardFk(asUuid(row.approved_by), ctx.userIds);
    const permittedMinutes = Math.max(0, Math.round(asNumber(row.permitted_minutes ?? row.minutes, 0)));
    const createdAt = asDate(row.created_at) ?? date;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    if (!ctx.options.dryRun) {
      await ctx.prisma.latePermission.upsert({
        where: { employeeId_date: { employeeId, date } },
        update: {
          permittedMinutes,
          reason: asNullableString(row.reason),
          approvedById,
        },
        create: {
          ...(id ? { id } : {}),
          employeeId,
          date,
          permittedMinutes,
          reason: asNullableString(row.reason),
          approvedById,
          createdAt,
          updatedAt,
        },
      });
    }
    lpUpserted += 1;
  }
  recordStat(ctx, {
    table: "late_permissions",
    sourceRows: latePermsRes.rows.length,
    upserted: lpUpserted,
    skipped: lpSkipped,
    note: latePermsRes.missing ? "source table not found" : undefined,
  });

  // 5. Leave Requests (`leave_requests`)
  let lrUpserted = 0;
  let lrSkipped = 0;
  for (const row of leavesRes.rows) {
    const id = asUuid(row.id);
    const employeeId = asUuid(row.employee_id);
    const fromDate = asDateOnly(row.from_date ?? row.start_date);
    const toDate = asDateOnly(row.to_date ?? row.end_date ?? row.from_date);
    if (!id || !employeeId || !fromDate || !toDate || !ctx.employeeIds.has(employeeId)) {
      lrSkipped += 1;
      if (employeeId && !ctx.employeeIds.has(employeeId)) {
        addWarning(ctx, `leave_requests ${id ?? "unknown"} orphan employee_id ${employeeId} skipped`);
      }
      continue;
    }

    const rawPeriod = asNullableString(row.half_day_period);
    const halfDayPeriod: HalfDayPeriod | null = rawPeriod
      ? normalizeEnum(rawPeriod, HALF_DAY_PERIODS, "FIRST_HALF", HALF_DAY_ALIASES)
      : null;
    const approvedById = guardFk(asUuid(row.approved_by), ctx.userIds);
    const createdAt = asDate(row.created_at) ?? fromDate;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      employeeId,
      type: normalizeEnum(row.type ?? row.leave_type, LEAVE_TYPES, "CASUAL"),
      fromDate,
      toDate,
      isHalfDay: asBoolean(row.is_half_day, false),
      halfDayPeriod,
      startTime: asNullableString(row.start_time, 16),
      reason: asNullableString(row.reason),
      status: normalizeEnum(row.status, LEAVE_STATUSES, "PENDING"),
      approvedById,
      approvedAt: asDate(row.approved_at),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.leaveRequest.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }
    lrUpserted += 1;
  }
  recordStat(ctx, {
    table: "leave_requests",
    sourceRows: leavesRes.rows.length,
    upserted: lrUpserted,
    skipped: lrSkipped,
  });

  // 6. Salary Sheets (`salary_sheets`, unique on [employeeId, month])
  let salUpserted = 0;
  let salSkipped = 0;
  for (const row of salaryRes.rows) {
    const id = asUuid(row.id);
    const employeeId = asUuid(row.employee_id);
    const rawMonth = asNullableString(row.month);
    const month = rawMonth ? rawMonth.slice(0, 7) : null;
    if (!employeeId || !month || !ctx.employeeIds.has(employeeId)) {
      salSkipped += 1;
      if (employeeId && !ctx.employeeIds.has(employeeId)) {
        addWarning(ctx, `salary_sheets ${id ?? "unknown"} orphan employee_id ${employeeId} skipped`);
      }
      continue;
    }

    const baseSalary = asDecimal(row.base_salary, 0);
    const deductions = asDecimal(row.deductions, 0);
    const netPayable =
      row.net_payable !== null && row.net_payable !== undefined
        ? asDecimal(row.net_payable)
        : asDecimal(asNumber(row.base_salary, 0) - asNumber(row.deductions, 0));
    const allowances = asJsonValue(row.allowances, []);
    const recordedById = guardFk(asUuid(row.recorded_by ?? row.created_by), ctx.userIds);
    const status = normalizeEnum(row.status, SALARY_STATUSES, "DRAFT");
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    if (!ctx.options.dryRun) {
      await ctx.prisma.salarySheet.upsert({
        where: { employeeId_month: { employeeId, month } },
        update: {
          baseSalary,
          allowances,
          deductions,
          netPayable,
          status,
          paidAt: asDate(row.paid_at),
          recordedById,
        },
        create: {
          ...(id ? { id } : {}),
          employeeId,
          month,
          baseSalary,
          allowances,
          deductions,
          netPayable,
          status,
          paidAt: asDate(row.paid_at),
          recordedById,
          createdAt,
          updatedAt,
        },
      });
    }
    salUpserted += 1;
  }
  recordStat(ctx, {
    table: "salary_sheets",
    sourceRows: salaryRes.rows.length,
    upserted: salUpserted,
    skipped: salSkipped,
    note: salaryRes.missing ? "source table not found" : undefined,
  });
}
