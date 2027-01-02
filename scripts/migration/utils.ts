import { existsSync, readFileSync } from "fs";
import path from "path";
import { Prisma } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ALL_MIGRATION_GROUPS,
  type MigrationContext,
  type MigrationGroup,
  type MigrationOptions,
  type RowRecord,
  type TableMigrationStat,
} from "./types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 1000;

/**
 * Loads key=value pairs from a dotenv file without overwriting variables
 * already explicitly passed via shell environment.
 */
export function loadEnvFileIfExists(filePath: string): boolean {
  const resolved = path.resolve(process.cwd(), filePath);
  if (!existsSync(resolved)) return false;

  const raw = readFileSync(resolved, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    if (!key || process.env[key] !== undefined) continue;

    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
  return true;
}

export function parseMigrationCliArgs(argv: readonly string[]): MigrationOptions {
  let dryRun = false;
  let withFiles = false;
  let showHelp = false;
  let envFile = ".env.migration";
  let tempPassword: string | null = null;
  let groups = new Set<MigrationGroup>(ALL_MIGRATION_GROUPS);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      showHelp = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--with-files") {
      withFiles = true;
    } else if (arg.startsWith("--only=")) {
      groups = parseOnlyGroups(arg.slice("--only=".length));
    } else if (arg === "--only" && argv[i + 1]) {
      groups = parseOnlyGroups(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--env=")) {
      envFile = arg.slice("--env=".length).trim() || envFile;
    } else if (arg === "--env" && argv[i + 1]) {
      envFile = argv[i + 1].trim() || envFile;
      i += 1;
    } else if (arg.startsWith("--env-file=")) {
      envFile = arg.slice("--env-file=".length).trim() || envFile;
    } else if (arg === "--env-file" && argv[i + 1]) {
      envFile = argv[i + 1].trim() || envFile;
      i += 1;
    } else if (arg.startsWith("--temp-password=")) {
      tempPassword = arg.slice("--temp-password=".length);
    } else if (arg === "--temp-password" && argv[i + 1]) {
      tempPassword = argv[i + 1];
      i += 1;
    }
  }

  return {
    dryRun,
    withFiles,
    groups,
    envFile,
    tempPassword,
    showHelp,
  };
}

function parseOnlyGroups(raw: string): Set<MigrationGroup> {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized === "all") {
    return new Set<MigrationGroup>(ALL_MIGRATION_GROUPS);
  }
  const valid = new Set<string>(ALL_MIGRATION_GROUPS);
  const selected = new Set<MigrationGroup>();
  for (const token of normalized.split(",")) {
    const t = token.trim();
    if (!t) continue;
    if (!valid.has(t)) {
      throw new Error(
        `Unknown --only group "${t}". Allowed groups: ${ALL_MIGRATION_GROUPS.join(", ")}`
      );
    }
    selected.add(t as MigrationGroup);
  }
  if (selected.size === 0) {
    return new Set<MigrationGroup>(ALL_MIGRATION_GROUPS);
  }
  return selected;
}

export function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const msg = typeof record.message === "string" ? record.message.toLowerCase() : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

/**
 * Paginates a Supabase table in batches of 1000 rows (strictly READ-ONLY SELECT).
 * Gracefully handles missing optional tables without crashing the migration.
 */
export async function fetchAllRows(
  supabase: SupabaseClient,
  table: string,
  orderCol?: string
): Promise<{ rows: RowRecord[]; missing: boolean; error?: string }> {
  const allRows: RowRecord[] = [];
  let offset = 0;

  while (true) {
    let query = supabase.from(table).select("*").range(offset, offset + PAGE_SIZE - 1);
    if (orderCol) {
      query = query.order(orderCol, { ascending: true });
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        return { rows: [], missing: true };
      }
      // Retry without ordering if the requested order column doesn't exist
      if (orderCol && error.message.toLowerCase().includes("column")) {
        return fetchAllRows(supabase, table);
      }
      return { rows: [], missing: false, error: error.message };
    }

    const batch = (Array.isArray(data) ? data : []) as RowRecord[];
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return { rows: allRows, missing: false };
}

export function recordStat(ctx: MigrationContext, stat: TableMigrationStat): void {
  ctx.stats.push(stat);
}

export function addWarning(ctx: MigrationContext, message: string): void {
  ctx.warnings.push(message);
}

// ----------------- Strict Type Converters (Zero `any`) -----------------

export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

export function asNullableString(value: unknown, maxLen?: number): string | null {
  if (value === null || value === undefined) return null;
  const s = asString(value).trim();
  if (!s) return null;
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function asClippedString(value: unknown, fallback: string, maxLen: number): string {
  const s = asString(value).trim() || fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function asUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const low = value.trim().toLowerCase();
    if (low === "true" || low === "1") return true;
    if (low === "false" || low === "0") return false;
  }
  if (typeof value === "number") return value !== 0;
  return fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function asDecimal(value: unknown, fallback = 0): Prisma.Decimal {
  const n = Math.round((asNumber(value, fallback) + Number.EPSILON) * 100) / 100;
  return new Prisma.Decimal(n.toFixed(2));
}

export function asDate(value: unknown, fallback?: Date): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback ?? null;
}

export function asDateOnly(value: unknown, fallback?: Date): Date | null {
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`);
    }
  }
  const d = asDate(value, fallback);
  if (!d) return null;
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function asJsonValue(
  value: unknown,
  fallback: Prisma.InputJsonValue
): Prisma.InputJsonValue {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as Prisma.InputJsonValue;
    } catch {
      return fallback;
    }
  }
  return value as Prisma.InputJsonValue;
}

export function normalizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  aliases?: Record<string, T>
): T {
  const raw = asString(value).trim();
  if (!raw) return fallback;
  const upper = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (aliases && aliases[raw.toLowerCase()]) {
    return aliases[raw.toLowerCase()];
  }
  if (aliases && aliases[upper]) {
    return aliases[upper];
  }
  if ((allowed as readonly string[]).includes(upper)) {
    return upper as T;
  }
  return fallback;
}

export function slugifyRole(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

/**
 * Sorts hierarchical rows so parents always appear before their children.
 * Breaks any accidental parent cycles safely by appending remaining nodes.
 */
export function topologicalSortByParent(
  rows: RowRecord[],
  idKey = "id",
  parentKey = "parent_id"
): RowRecord[] {
  const byId = new Map<string, RowRecord>();
  for (const row of rows) {
    const id = asUuid(row[idKey]);
    if (id) byId.set(id, row);
  }

  const placed = new Set<string>();
  const ordered: RowRecord[] = [];
  let remaining = Array.from(byId.entries());

  while (remaining.length > 0) {
    const nextRemaining: Array<[string, RowRecord]> = [];
    let progressed = false;

    for (const [id, row] of remaining) {
      const parentId = asUuid(row[parentKey]);
      if (!parentId || parentId === id || !byId.has(parentId) || placed.has(parentId)) {
        ordered.push(row);
        placed.add(id);
        progressed = true;
      } else {
        nextRemaining.push([id, row]);
      }
    }

    if (!progressed) {
      // Cycle fallback: push remaining nodes so nothing is dropped
      for (const [id, row] of nextRemaining) {
        ordered.push(row);
        placed.add(id);
      }
      break;
    }

    remaining = nextRemaining;
  }

  return ordered;
}

export function printSummaryReport(ctx: MigrationContext, durationMs: number): void {
  const modeLabel = ctx.options.dryRun ? "DRY RUN (NO MYSQL WRITES)" : "LIVE UPSERT";
  console.log("\n===============================================================================");
  console.log(`  CodeNext IT HQ — Supabase -> MySQL Migration Summary [${modeLabel}]`);
  console.log("===============================================================================");

  const header = `${"Table".padEnd(28)} | ${"Source".padStart(7)} | ${"Upserted".padStart(8)} | ${"Skipped".padStart(7)} | Notes`;
  console.log(header);
  console.log("-".repeat(95));

  let totalSource = 0;
  let totalUpserted = 0;
  let totalSkipped = 0;

  for (const s of ctx.stats) {
    totalSource += s.sourceRows;
    totalUpserted += s.upserted;
    totalSkipped += s.skipped;
    console.log(
      `${s.table.padEnd(28)} | ${String(s.sourceRows).padStart(7)} | ${String(s.upserted).padStart(8)} | ${String(s.skipped).padStart(7)} | ${s.note ?? ""}`
    );
  }

  console.log("-".repeat(95));
  console.log(
    `${"TOTAL".padEnd(28)} | ${String(totalSource).padStart(7)} | ${String(totalUpserted).padStart(8)} | ${String(totalSkipped).padStart(7)} | ${(durationMs / 1000).toFixed(2)}s`
  );

  if (ctx.warnings.length > 0) {
    console.log(`\nWarnings / Orphan Notices (${ctx.warnings.length}):`);
    for (const w of ctx.warnings.slice(0, 50)) {
      console.log(`  - ${w}`);
    }
    if (ctx.warnings.length > 50) {
      console.log(`  ... and ${ctx.warnings.length - 50} more warnings.`);
    }
  } else {
    console.log("\nWarnings / Orphan Notices: 0");
  }
  console.log("===============================================================================\n");
}
