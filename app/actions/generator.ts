"use server";

import { revalidatePath } from "next/cache";
import { GeneratorFuelType, GeneratorStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  getDhakaTodayIso,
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

// ---------------------------------------------------------------------------
// Serialized DTOs
// ---------------------------------------------------------------------------

export interface GeneratorDto {
  id: string;
  name: string;
  model: string | null;
  capacity: string | null;
  fuelType: GeneratorFuelType;
  fuelCapacity: number;
  currentHours: number;
  status: GeneratorStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratorRunLogDto {
  id: string;
  generatorId: string;
  startedAt: string;
  stoppedAt: string | null;
  date: string;
  onTime: string;
  offTime: string | null;
  durationMinutes: number | null;
  operatorName: string;
  signedByName: string | null;
  purpose: string;
  notes: string | null;
  createdAt: string;
}

export interface GeneratorRefuelingLogDto {
  id: string;
  generatorId: string;
  refueledAt: string;
  itemType: string;
  litersAdded: number;
  cost: number;
  currency: string;
  vendor: string | null;
  notes: string | null;
  loggedById: string | null;
  loggedByName: string | null;
  createdAt: string;
}

export interface GeneratorMaintenanceLogDto {
  id: string;
  generatorId: string;
  serviceDate: string;
  serviceType: string;
  hoursAtService: number | null;
  cost: number;
  currency: string;
  performedBy: string | null;
  details: string | null;
  loggedById: string | null;
  loggedByName: string | null;
  createdAt: string;
}

export interface GeneratorAnalyticsMonth {
  month: string; // YYYY-MM
  label: string; // e.g. "Dec 26"
  runHours: number;
  runsCount: number;
  fuelLiters: number;
  fuelCost: number;
  maintenanceCost: number;
}

export interface GeneratorKpis {
  totalRunHoursAllTime: number;
  totalRunHoursInRange: number;
  totalRunsInRange: number;
  totalFuelLitersAllTime: number;
  totalFuelLitersInRange: number;
  totalFuelCostInRange: number;
  totalMobilLitersInRange: number;
  totalMaintenanceCostInRange: number;
  avgFuelCostPerHour: number;
  avgLitersPerHour: number;
  lastMaintenanceDate: string | null;
  hoursSinceLastService: number | null;
}

export interface GeneratorDashboardData {
  generators: GeneratorDto[];
  selectedGeneratorId: string | null;
  activeRun: GeneratorRunLogDto | null;
  runLogs: GeneratorRunLogDto[];
  refuelingLogs: GeneratorRefuelingLogDto[];
  maintenanceLogs: GeneratorMaintenanceLogDto[];
  staffNames: string[];
  currentUserName: string;
  isAdmin: boolean;
  kpis: GeneratorKpis;
  monthlySeries: GeneratorAnalyticsMonth[];
  rangeStart: string | null;
  rangeEnd: string | null;
}

// ---------------------------------------------------------------------------
// Dhaka Time & Formatting Helpers
// ---------------------------------------------------------------------------

const DHAKA_OFFSET = "+06:00";

function formatDhaka12hTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "12";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = (parts.find((p) => p.type === "dayPeriod")?.value ?? "AM").toUpperCase();
  return `${hour}:${minute} ${period}`;
}

function format24hTo12h(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm.trim();
  const h24 = Math.min(23, Math.max(0, Number.parseInt(match[1], 10)));
  const min = Math.min(59, Math.max(0, Number.parseInt(match[2], 10)));
  const period = h24 >= 12 ? "PM" : "AM";
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${String(h12).padStart(2, "0")}:${String(min).padStart(2, "0")} ${period}`;
}

function buildDhakaTimestamp(dateIso: string, hhmm24: string): Date {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm24.trim());
  const hh = match ? String(Math.min(23, Math.max(0, Number.parseInt(match[1], 10)))).padStart(2, "0") : "00";
  const mm = match ? String(Math.min(59, Math.max(0, Number.parseInt(match[2], 10)))).padStart(2, "0") : "00";
  return new Date(`${dateIso}T${hh}:${mm}:00${DHAKA_OFFSET}`);
}

function getDhakaMonthKey(date: Date): string {
  const iso = getDhakaTodayIso(date);
  return iso.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(dt);
}

function mapGenerator(g: {
  id: string;
  name: string;
  model: string | null;
  capacity: string | null;
  fuelType: GeneratorFuelType;
  fuelCapacity: Prisma.Decimal;
  currentHours: Prisma.Decimal;
  status: GeneratorStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): GeneratorDto {
  return {
    id: g.id,
    name: g.name,
    model: g.model,
    capacity: g.capacity,
    fuelType: g.fuelType,
    fuelCapacity: serializeDecimal(g.fuelCapacity),
    currentHours: serializeDecimal(g.currentHours),
    status: g.status,
    notes: g.notes,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

function mapRunLog(r: {
  id: string;
  generatorId: string;
  startedAt: Date;
  stoppedAt: Date | null;
  date: Date;
  onTime: string;
  offTime: string | null;
  durationMinutes: number | null;
  operatorName: string;
  signedByName: string | null;
  purpose: string;
  notes: string | null;
  createdAt: Date;
}): GeneratorRunLogDto {
  return {
    id: r.id,
    generatorId: r.generatorId,
    startedAt: r.startedAt.toISOString(),
    stoppedAt: r.stoppedAt ? r.stoppedAt.toISOString() : null,
    date: formatDateOnlyIso(r.date),
    onTime: r.onTime,
    offTime: r.offTime,
    durationMinutes: r.durationMinutes,
    operatorName: r.operatorName,
    signedByName: r.signedByName,
    purpose: r.purpose,
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

const generatorFormSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Generator name is required").max(191),
  model: z.string().trim().max(120).optional().nullable(),
  capacity: z.string().trim().max(64).optional().nullable(),
  fuelType: z.nativeEnum(GeneratorFuelType).default(GeneratorFuelType.DIESEL),
  fuelCapacity: z.coerce.number().min(0).max(100000).default(0),
  currentHours: z.coerce.number().min(0).max(1000000).default(0),
  status: z.nativeEnum(GeneratorStatus).default(GeneratorStatus.ACTIVE),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const startRunSchema = z.object({
  generatorId: z.string().uuid("Select a valid generator"),
  operatorName: z.string().trim().min(1, "Operator name is required").max(120),
  purpose: z.enum(["outage", "testing", "maintenance"]).default("outage"),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const stopRunSchema = z.object({
  runId: z.string().uuid("Invalid run log ID"),
  signedByName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const time24Regex = /^([01]?\d|2[0-3]):[0-5]\d$/;
const dateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;

const manualRunSchema = z.object({
  id: z.string().uuid().optional(),
  generatorId: z.string().uuid("Select a valid generator"),
  date: z.string().regex(dateIsoRegex, "Valid date (YYYY-MM-DD) is required"),
  onTime24: z.string().regex(time24Regex, "Valid ON time is required"),
  offTime24: z.string().regex(time24Regex, "Valid OFF time is required"),
  operatorName: z.string().trim().min(1, "Operator name is required").max(120),
  signedByName: z.string().trim().max(120).optional().nullable(),
  purpose: z.enum(["outage", "testing", "maintenance"]).default("outage"),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const refuelingSchema = z.object({
  generatorId: z.string().uuid("Select a valid generator"),
  date: z.string().regex(dateIsoRegex, "Valid refueling date is required"),
  time24: z.string().regex(time24Regex, "Valid time is required").optional(),
  itemType: z.enum(["petrol", "octane", "diesel", "mobil"]).default("petrol"),
  litersAdded: z.coerce.number().positive("Liters must be greater than 0").max(100000),
  cost: z.coerce.number().min(0, "Cost cannot be negative").max(100000000),
  currency: z.string().trim().min(3).max(10).default("BDT"),
  vendor: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const maintenanceSchema = z.object({
  generatorId: z.string().uuid("Select a valid generator"),
  serviceDate: z.string().regex(dateIsoRegex, "Valid service date is required"),
  serviceType: z.string().trim().min(1, "Service type is required").max(120),
  hoursAtService: z.coerce.number().min(0).max(1000000).optional().nullable(),
  cost: z.coerce.number().min(0, "Cost cannot be negative").max(100000000),
  currency: z.string().trim().min(3).max(10).default("BDT"),
  performedBy: z.string().trim().max(120).optional().nullable(),
  details: z.string().trim().max(3000).optional().nullable(),
});

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function getGeneratorDashboard(params?: {
  generatorId?: string | null;
  rangeStart?: string | null;
  rangeEnd?: string | null;
}): Promise<ActionResult<GeneratorDashboardData>> {
  try {
    const auth = await requireModule("infrastructure_generator");

    const rangeStart =
      params?.rangeStart && dateIsoRegex.test(params.rangeStart)
        ? params.rangeStart
        : null;
    const rangeEnd =
      params?.rangeEnd && dateIsoRegex.test(params.rangeEnd)
        ? params.rangeEnd
        : null;

    const [generators, staffUsers, currentUser] = await Promise.all([
      prisma.generator.findMany({
        orderBy: [{ status: "asc" }, { name: "asc" }],
      }),
      prisma.user.findMany({
        where: { isActive: true, clientId: null },
        select: { name: true },
        orderBy: { name: "asc" },
      }),
      prisma.user.findUnique({
        where: { id: auth.userId },
        select: { name: true },
      }),
    ]);

    const mappedGenerators = generators.map(mapGenerator);
    const selected =
      (params?.generatorId
        ? mappedGenerators.find((g) => g.id === params.generatorId)
        : undefined) ??
      mappedGenerators[0] ??
      null;

    const staffNames = staffUsers.map((u) => u.name).filter((n) => n.trim().length > 0);
    const currentUserName = currentUser?.name ?? auth.session.user.name ?? "Staff";

    if (!selected) {
      return ok({
        generators: [],
        selectedGeneratorId: null,
        activeRun: null,
        runLogs: [],
        refuelingLogs: [],
        maintenanceLogs: [],
        staffNames,
        currentUserName,
        isAdmin: auth.access.isAdmin,
        kpis: {
          totalRunHoursAllTime: 0,
          totalRunHoursInRange: 0,
          totalRunsInRange: 0,
          totalFuelLitersAllTime: 0,
          totalFuelLitersInRange: 0,
          totalFuelCostInRange: 0,
          totalMobilLitersInRange: 0,
          totalMaintenanceCostInRange: 0,
          avgFuelCostPerHour: 0,
          avgLitersPerHour: 0,
          lastMaintenanceDate: null,
          hoursSinceLastService: null,
        },
        monthlySeries: [],
        rangeStart,
        rangeEnd,
      });
    }

    const [allRunLogs, allRefuelingLogs, allMaintenanceLogs] = await Promise.all([
      prisma.generatorRunLog.findMany({
        where: { generatorId: selected.id },
        orderBy: [{ date: "desc" }, { startedAt: "desc" }],
      }),
      prisma.generatorRefuelingLog.findMany({
        where: { generatorId: selected.id },
        include: { loggedBy: { select: { name: true } } },
        orderBy: { refueledAt: "desc" },
      }),
      prisma.generatorMaintenanceLog.findMany({
        where: { generatorId: selected.id },
        include: { loggedBy: { select: { name: true } } },
        orderBy: { serviceDate: "desc" },
      }),
    ]);

    const activeRunRow = allRunLogs.find((r) => r.stoppedAt === null) ?? null;

    const isDateInRange = (isoDate: string): boolean => {
      if (rangeStart && isoDate < rangeStart) return false;
      if (rangeEnd && isoDate > rangeEnd) return false;
      return true;
    };

    const mappedRuns = allRunLogs.map(mapRunLog);
    const mappedRefueling: GeneratorRefuelingLogDto[] = allRefuelingLogs.map((f) => ({
      id: f.id,
      generatorId: f.generatorId,
      refueledAt: f.refueledAt.toISOString(),
      itemType: f.itemType,
      litersAdded: serializeDecimal(f.litersAdded),
      cost: serializeDecimal(f.cost),
      currency: f.currency,
      vendor: f.vendor,
      notes: f.notes,
      loggedById: f.loggedById,
      loggedByName: f.loggedBy?.name ?? null,
      createdAt: f.createdAt.toISOString(),
    }));
    const mappedMaintenance: GeneratorMaintenanceLogDto[] = allMaintenanceLogs.map((m) => ({
      id: m.id,
      generatorId: m.generatorId,
      serviceDate: formatDateOnlyIso(m.serviceDate),
      serviceType: m.serviceType,
      hoursAtService: m.hoursAtService !== null ? serializeDecimal(m.hoursAtService) : null,
      cost: serializeDecimal(m.cost),
      currency: m.currency,
      performedBy: m.performedBy,
      details: m.details,
      loggedById: m.loggedById,
      loggedByName: m.loggedBy?.name ?? null,
      createdAt: m.createdAt.toISOString(),
    }));

    const filteredRuns = mappedRuns.filter((r) => isDateInRange(r.date));
    const filteredRefueling = mappedRefueling.filter((f) =>
      isDateInRange(getDhakaTodayIso(new Date(f.refueledAt)))
    );
    const filteredMaintenance = mappedMaintenance.filter((m) => isDateInRange(m.serviceDate));

    const totalRunMinutesAllTime = mappedRuns.reduce(
      (sum, r) => sum + (r.durationMinutes ?? 0),
      0
    );
    const totalRunMinutesInRange = filteredRuns.reduce(
      (sum, r) => sum + (r.durationMinutes ?? 0),
      0
    );
    const totalRunHoursAllTime = toMoney(totalRunMinutesAllTime / 60);
    const totalRunHoursInRange = toMoney(totalRunMinutesInRange / 60);

    const totalFuelLitersAllTime = toMoney(
      mappedRefueling
        .filter((f) => f.itemType.toLowerCase() !== "mobil")
        .reduce((sum, f) => sum + f.litersAdded, 0)
    );
    const totalFuelLitersInRange = toMoney(
      filteredRefueling
        .filter((f) => f.itemType.toLowerCase() !== "mobil")
        .reduce((sum, f) => sum + f.litersAdded, 0)
    );
    const totalMobilLitersInRange = toMoney(
      filteredRefueling
        .filter((f) => f.itemType.toLowerCase() === "mobil")
        .reduce((sum, f) => sum + f.litersAdded, 0)
    );
    const totalFuelCostInRange = toMoney(
      filteredRefueling.reduce((sum, f) => sum + f.cost, 0)
    );
    const totalMaintenanceCostInRange = toMoney(
      filteredMaintenance.reduce((sum, m) => sum + m.cost, 0)
    );

    const avgFuelCostPerHour =
      totalRunHoursInRange > 0 ? toMoney(totalFuelCostInRange / totalRunHoursInRange) : 0;
    const avgLitersPerHour =
      totalRunHoursInRange > 0 ? toMoney(totalFuelLitersInRange / totalRunHoursInRange) : 0;

    const latestMaintenance = mappedMaintenance[0] ?? null;
    const effectiveTotalHours = Math.max(selected.currentHours, totalRunHoursAllTime);
    const hoursSinceLastService =
      latestMaintenance?.hoursAtService !== null &&
      latestMaintenance?.hoursAtService !== undefined
        ? toMoney(Math.max(0, effectiveTotalHours - latestMaintenance.hoursAtService))
        : null;

    // Build monthly series (last 12 months with data or trailing 12 months)
    const monthBucket = new Map<
      string,
      {
        runMinutes: number;
        runsCount: number;
        fuelLiters: number;
        fuelCost: number;
        maintenanceCost: number;
      }
    >();

    const ensureBucket = (key: string) => {
      let existing = monthBucket.get(key);
      if (!existing) {
        existing = {
          runMinutes: 0,
          runsCount: 0,
          fuelLiters: 0,
          fuelCost: 0,
          maintenanceCost: 0,
        };
        monthBucket.set(key, existing);
      }
      return existing;
    };

    for (const run of filteredRuns) {
      const key = run.date.slice(0, 7);
      const bucket = ensureBucket(key);
      bucket.runMinutes += run.durationMinutes ?? 0;
      bucket.runsCount += 1;
    }

    for (const refuel of filteredRefueling) {
      const key = getDhakaMonthKey(new Date(refuel.refueledAt));
      const bucket = ensureBucket(key);
      if (refuel.itemType.toLowerCase() !== "mobil") {
        bucket.fuelLiters += refuel.litersAdded;
      }
      bucket.fuelCost += refuel.cost;
    }

    for (const maint of filteredMaintenance) {
      const key = maint.serviceDate.slice(0, 7);
      const bucket = ensureBucket(key);
      bucket.maintenanceCost += maint.cost;
    }

    const sortedMonthKeys = Array.from(monthBucket.keys()).sort().slice(-12);
    const monthlySeries: GeneratorAnalyticsMonth[] = sortedMonthKeys.map((month) => {
      const b = monthBucket.get(month)!;
      return {
        month,
        label: formatMonthLabel(month),
        runHours: toMoney(b.runMinutes / 60),
        runsCount: b.runsCount,
        fuelLiters: toMoney(b.fuelLiters),
        fuelCost: toMoney(b.fuelCost),
        maintenanceCost: toMoney(b.maintenanceCost),
      };
    });

    return ok({
      generators: mappedGenerators,
      selectedGeneratorId: selected.id,
      activeRun: activeRunRow ? mapRunLog(activeRunRow) : null,
      runLogs: filteredRuns,
      refuelingLogs: filteredRefueling,
      maintenanceLogs: filteredMaintenance,
      staffNames,
      currentUserName,
      isAdmin: auth.access.isAdmin,
      kpis: {
        totalRunHoursAllTime,
        totalRunHoursInRange,
        totalRunsInRange: filteredRuns.length,
        totalFuelLitersAllTime,
        totalFuelLitersInRange,
        totalFuelCostInRange,
        totalMobilLitersInRange,
        totalMaintenanceCostInRange,
        avgFuelCostPerHour,
        avgLitersPerHour,
        lastMaintenanceDate: latestMaintenance?.serviceDate ?? null,
        hoursSinceLastService,
      },
      monthlySeries,
      rangeStart,
      rangeEnd,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load generator logs");
  }
}

// ---------------------------------------------------------------------------
// Generator Asset Mutations
// ---------------------------------------------------------------------------

export async function createGenerator(
  rawInput: z.input<typeof generatorFormSchema>
): Promise<ActionResult<GeneratorDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = generatorFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.generator.create({
      data: {
        name: v.name,
        model: v.model || null,
        capacity: v.capacity || null,
        fuelType: v.fuelType,
        fuelCapacity: toPrismaDecimal(v.fuelCapacity),
        currentHours: toPrismaDecimal(v.currentHours),
        status: v.status,
        notes: v.notes || null,
      },
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapGenerator(created));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create generator");
  }
}

export async function updateGenerator(
  rawInput: z.input<typeof generatorFormSchema>
): Promise<ActionResult<GeneratorDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = generatorFormSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));
    if (!parsed.data.id) return fail("Generator ID is required");

    const v = parsed.data;
    const updated = await prisma.generator.update({
      where: { id: v.id },
      data: {
        name: v.name,
        model: v.model || null,
        capacity: v.capacity || null,
        fuelType: v.fuelType,
        fuelCapacity: toPrismaDecimal(v.fuelCapacity),
        currentHours: toPrismaDecimal(v.currentHours),
        status: v.status,
        notes: v.notes || null,
      },
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapGenerator(updated));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update generator");
  }
}

// ---------------------------------------------------------------------------
// Run Log Lifecycle Mutations (Start / Stop / Manual / Edit / Delete)
// ---------------------------------------------------------------------------

export async function startGeneratorRun(
  rawInput: z.input<typeof startRunSchema>
): Promise<ActionResult<GeneratorRunLogDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = startRunSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const now = new Date();
    const todayIso = getDhakaTodayIso(now);
    const onTime = formatDhaka12hTime(now);

    const created = await prisma.$transaction(async (tx) => {
      const [generator, existingActive] = await Promise.all([
        tx.generator.findUnique({ where: { id: v.generatorId }, select: { id: true } }),
        tx.generatorRunLog.findFirst({
          where: { generatorId: v.generatorId, stoppedAt: null },
          select: { id: true },
        }),
      ]);

      if (!generator) throw new Error("Generator not found");
      if (existingActive) {
        throw new Error(
          "This generator already has an active running session. Please stop it before starting a new run."
        );
      }

      return tx.generatorRunLog.create({
        data: {
          generatorId: v.generatorId,
          startedAt: now,
          stoppedAt: null,
          date: parseIsoDateOnly(todayIso),
          onTime,
          offTime: null,
          durationMinutes: null,
          operatorName: v.operatorName,
          purpose: v.purpose,
          notes: v.notes || null,
        },
      });
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapRunLog(created));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to start generator run");
  }
}

export async function stopGeneratorRun(
  rawInput: z.input<typeof stopRunSchema>
): Promise<ActionResult<GeneratorRunLogDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = stopRunSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const stopped = await prisma.$transaction(async (tx) => {
      const run = await tx.generatorRunLog.findUnique({
        where: { id: v.runId },
        include: { generator: { select: { id: true, currentHours: true } } },
      });

      if (!run) throw new Error("Run log not found");
      if (run.stoppedAt !== null) throw new Error("This generator session is already stopped");

      const now = new Date();
      const durationMinutes = Math.max(
        1,
        Math.round((now.getTime() - run.startedAt.getTime()) / 60000)
      );
      const offTime = formatDhaka12hTime(now);

      const updatedRun = await tx.generatorRunLog.update({
        where: { id: run.id },
        data: {
          stoppedAt: now,
          offTime,
          durationMinutes,
          signedByName: v.signedByName ? v.signedByName : run.signedByName,
          notes: v.notes !== undefined ? v.notes || null : run.notes,
        },
      });

      await tx.generator.update({
        where: { id: run.generatorId },
        data: {
          currentHours: {
            increment: toPrismaDecimal(durationMinutes / 60),
          },
        },
      });

      return updatedRun;
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapRunLog(stopped));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to stop generator run");
  }
}

export async function createManualRunLog(
  rawInput: z.input<typeof manualRunSchema>
): Promise<ActionResult<GeneratorRunLogDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = manualRunSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const startedAt = buildDhakaTimestamp(v.date, v.onTime24);
    let stoppedAt = buildDhakaTimestamp(v.date, v.offTime24);
    if (stoppedAt.getTime() <= startedAt.getTime()) {
      // Overnight run rolls over to next calendar day
      stoppedAt = new Date(stoppedAt.getTime() + 24 * 60 * 60 * 1000);
    }
    const durationMinutes = Math.max(
      1,
      Math.round((stoppedAt.getTime() - startedAt.getTime()) / 60000)
    );

    const created = await prisma.$transaction(async (tx) => {
      const [gen, overlapping] = await Promise.all([
        tx.generator.findUnique({
          where: { id: v.generatorId },
          select: { id: true },
        }),
        tx.generatorRunLog.findFirst({
          where: {
            generatorId: v.generatorId,
            stoppedAt: { not: null, gt: startedAt },
            startedAt: { lt: stoppedAt },
          },
          select: { id: true },
        }),
      ]);
      if (!gen) throw new Error("Generator not found");
      if (overlapping) {
        throw new Error("This run overlaps with an existing recorded generator session.");
      }

      const run = await tx.generatorRunLog.create({
        data: {
          generatorId: v.generatorId,
          startedAt,
          stoppedAt,
          date: parseIsoDateOnly(v.date),
          onTime: format24hTo12h(v.onTime24),
          offTime: format24hTo12h(v.offTime24),
          durationMinutes,
          operatorName: v.operatorName,
          signedByName: v.signedByName || null,
          purpose: v.purpose,
          notes: v.notes || null,
        },
      });

      await tx.generator.update({
        where: { id: gen.id },
        data: {
          currentHours: {
            increment: toPrismaDecimal(durationMinutes / 60),
          },
        },
      });

      return run;
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapRunLog(created));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to log manual generator run");
  }
}

export async function updateRunLog(
  rawInput: z.input<typeof manualRunSchema>
): Promise<ActionResult<GeneratorRunLogDto>> {
  try {
    await requireModule("infrastructure_generator");
    const parsed = manualRunSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));
    if (!parsed.data.id) return fail("Run log ID is required");

    const v = parsed.data;
    const startedAt = buildDhakaTimestamp(v.date, v.onTime24);
    let stoppedAt = buildDhakaTimestamp(v.date, v.offTime24);
    if (stoppedAt.getTime() <= startedAt.getTime()) {
      stoppedAt = new Date(stoppedAt.getTime() + 24 * 60 * 60 * 1000);
    }
    const newDuration = Math.max(
      1,
      Math.round((stoppedAt.getTime() - startedAt.getTime()) / 60000)
    );

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.generatorRunLog.findUnique({
        where: { id: v.id },
        include: { generator: { select: { id: true, currentHours: true } } },
      });
      if (!existing) throw new Error("Run log not found");
      if (existing.stoppedAt === null) {
        throw new Error(
          "Cannot manually edit an active running session. Stop the generator first."
        );
      }

      const overlapping = await tx.generatorRunLog.findFirst({
        where: {
          id: { not: existing.id },
          generatorId: existing.generatorId,
          stoppedAt: { not: null, gt: startedAt },
          startedAt: { lt: stoppedAt },
        },
        select: { id: true },
      });
      if (overlapping) {
        throw new Error("Updated run times overlap with another recorded session.");
      }

      const oldDuration = existing.durationMinutes ?? 0;
      const deltaMinutes = newDuration - oldDuration;

      const run = await tx.generatorRunLog.update({
        where: { id: existing.id },
        data: {
          startedAt,
          stoppedAt,
          date: parseIsoDateOnly(v.date),
          onTime: format24hTo12h(v.onTime24),
          offTime: format24hTo12h(v.offTime24),
          durationMinutes: newDuration,
          operatorName: v.operatorName,
          signedByName: v.signedByName || null,
          purpose: v.purpose,
          notes: v.notes || null,
        },
      });

      if (deltaMinutes !== 0) {
        const deltaHours = deltaMinutes / 60;
        const currentHoursNum = serializeDecimal(existing.generator.currentHours);
        if (currentHoursNum + deltaHours < 0) {
          await tx.generator.update({
            where: { id: existing.generatorId },
            data: { currentHours: toPrismaDecimal(0) },
          });
        } else {
          await tx.generator.update({
            where: { id: existing.generatorId },
            data: {
              currentHours: {
                increment: toPrismaDecimal(deltaHours),
              },
            },
          });
        }
      }

      return run;
    });

    revalidatePath("/infrastructure/generator");
    return ok(mapRunLog(updated));
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update run log");
  }
}

export async function deleteRunLog(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("infrastructure_generator");
    if (!id) return fail("Run log ID is required");

    await prisma.$transaction(async (tx) => {
      const existing = await tx.generatorRunLog.findUnique({
        where: { id },
        include: { generator: { select: { id: true, currentHours: true } } },
      });
      if (!existing) throw new Error("Run log not found");

      await tx.generatorRunLog.delete({ where: { id } });

      if (existing.durationMinutes && existing.durationMinutes > 0) {
        const nextHours = toMoney(
          Math.max(
            0,
            serializeDecimal(existing.generator.currentHours) - existing.durationMinutes / 60
          )
        );
        await tx.generator.update({
          where: { id: existing.generatorId },
          data: { currentHours: toPrismaDecimal(nextHours) },
        });
      }
    });

    revalidatePath("/infrastructure/generator");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete run log");
  }
}

// ---------------------------------------------------------------------------
// Refueling & Maintenance Mutations
// ---------------------------------------------------------------------------

export async function createRefuelingLog(
  rawInput: z.input<typeof refuelingSchema>
): Promise<ActionResult<GeneratorRefuelingLogDto>> {
  try {
    const auth = await requireModule("infrastructure_generator");
    const parsed = refuelingSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const refueledAt = buildDhakaTimestamp(v.date, v.time24 ?? "12:00");

    const created = await prisma.generatorRefuelingLog.create({
      data: {
        generatorId: v.generatorId,
        refueledAt,
        itemType: v.itemType,
        litersAdded: toPrismaDecimal(v.litersAdded),
        cost: toPrismaDecimal(v.cost),
        currency: v.currency.toUpperCase(),
        vendor: v.vendor || null,
        notes: v.notes || null,
        loggedById: auth.userId,
      },
      include: { loggedBy: { select: { name: true } } },
    });

    revalidatePath("/infrastructure/generator");
    return ok({
      id: created.id,
      generatorId: created.generatorId,
      refueledAt: created.refueledAt.toISOString(),
      itemType: created.itemType,
      litersAdded: serializeDecimal(created.litersAdded),
      cost: serializeDecimal(created.cost),
      currency: created.currency,
      vendor: created.vendor,
      notes: created.notes,
      loggedById: created.loggedById,
      loggedByName: created.loggedBy?.name ?? null,
      createdAt: created.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to log refueling");
  }
}

export async function deleteRefuelingLog(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("infrastructure_generator");
    if (!id) return fail("Refueling log ID is required");

    await prisma.generatorRefuelingLog.delete({ where: { id } });
    revalidatePath("/infrastructure/generator");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete refueling log");
  }
}

export async function createMaintenanceLog(
  rawInput: z.input<typeof maintenanceSchema>
): Promise<ActionResult<GeneratorMaintenanceLogDto>> {
  try {
    const auth = await requireModule("infrastructure_generator");
    const parsed = maintenanceSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.generatorMaintenanceLog.create({
      data: {
        generatorId: v.generatorId,
        serviceDate: parseIsoDateOnly(v.serviceDate),
        serviceType: v.serviceType,
        hoursAtService:
          v.hoursAtService !== undefined && v.hoursAtService !== null
            ? toPrismaDecimal(v.hoursAtService)
            : null,
        cost: toPrismaDecimal(v.cost),
        currency: v.currency.toUpperCase(),
        performedBy: v.performedBy || null,
        details: v.details || null,
        loggedById: auth.userId,
      },
      include: { loggedBy: { select: { name: true } } },
    });

    revalidatePath("/infrastructure/generator");
    return ok({
      id: created.id,
      generatorId: created.generatorId,
      serviceDate: formatDateOnlyIso(created.serviceDate),
      serviceType: created.serviceType,
      hoursAtService:
        created.hoursAtService !== null ? serializeDecimal(created.hoursAtService) : null,
      cost: serializeDecimal(created.cost),
      currency: created.currency,
      performedBy: created.performedBy,
      details: created.details,
      loggedById: created.loggedById,
      loggedByName: created.loggedBy?.name ?? null,
      createdAt: created.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to log maintenance record");
  }
}

export async function deleteMaintenanceLog(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("infrastructure_generator");
    if (!id) return fail("Maintenance log ID is required");

    await prisma.generatorMaintenanceLog.delete({ where: { id } });
    revalidatePath("/infrastructure/generator");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete maintenance record");
  }
}
