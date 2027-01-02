import { existsSync, readFileSync } from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { hashPassword } from "better-auth/crypto";
import {
  ALL_MIGRATION_GROUPS,
  type MigrationContext,
  type MigrationGroup,
} from "./migration/types";
import {
  loadEnvFileIfExists,
  parseMigrationCliArgs,
  printSummaryReport,
} from "./migration/utils";
import {
  migrateUsersAndRbac,
  migrateWorkspaceSettings,
} from "./migration/migrate-auth-workspace";
import { migrateClients, migrateHr } from "./migration/migrate-clients-hr";
import { migrateDelivery, migrateFinance } from "./migration/migrate-finance-delivery";
import { migrateNotes, migrateOps, migrateVault } from "./migration/migrate-vault-notes-ops";
import { migrateStorageFiles } from "./migration/migrate-files";

function printHelp(): void {
  console.log(`
CodeNext IT HQ — Read-Only Supabase -> MySQL (Prisma v2) Data Migration CLI
===========================================================================

Strictly READ-ONLY against Supabase (zero writes/mutations to Supabase).
Idempotently upserts live Supabase data into MySQL preserving exact UUID PKs & FKs.

Usage:
  npx tsx scripts/migrate-from-supabase.ts [options]

Options:
  --dry-run                   Read & validate all Supabase tables without writing to MySQL
  --only=<groups>             Comma-separated group filter (default: all)
                              Allowed groups: ${ALL_MIGRATION_GROUPS.join(", ")}
  --with-files                Download Supabase Storage buckets (vault_attachments, note_assets,
                              branding, avatars) to ./storage and register StoredFile records
  --temp-password=<password>  Temporary Better Auth password (min 8 chars) for newly imported users
                              who do not already have a credential Account (fallback: MIGRATION_TEMP_PASSWORD)
  --env=<path>                Path to migration env file (default: .env.migration;
                              you may also pass Node's native --env-file=.env.migration before the script)
  -h, --help                  Show this help message and exit

Required Environment Variables (loaded from .env.migration — never from NEXT_PUBLIC_SUPABASE_*):
  SOURCE_SUPABASE_URL               Your live Supabase project URL
  SOURCE_SUPABASE_SERVICE_ROLE_KEY  Your live Supabase service_role key (used strictly read-only)
  DATABASE_URL                      Target MySQL Prisma URL (falls back to .env.local DATABASE_URL)

Optional Environment Variables:
  MIGRATION_TEMP_PASSWORD           Default temp password if --temp-password is not passed
  STORAGE_LOCAL_DIR                 Local disk storage root for --with-files (default: ./storage)

Examples (PowerShell):
  npx tsx scripts/migrate-from-supabase.ts --dry-run
  npx tsx scripts/migrate-from-supabase.ts --temp-password="ChangeMe@2027!"
  npx tsx scripts/migrate-from-supabase.ts --only=users,clients,finance
  npx tsx scripts/migrate-from-supabase.ts --with-files
`);
}

/**
 * Fallback loader that reads ONLY `DATABASE_URL` and `STORAGE_LOCAL_DIR` from `.env.local` / `.env`
 * if not already set in `.env.migration` or the shell environment.
 * Explicitly ignores any `NEXT_PUBLIC_SUPABASE_*` variables to keep Next.js decoupled.
 */
function loadDatabaseFallbackFromDotEnv(fileName: string): void {
  const allowedKeys = new Set(["DATABASE_URL", "STORAGE_LOCAL_DIR"]);
  const resolved = path.resolve(process.cwd(), fileName);
  if (!existsSync(resolved)) return;

  const raw = readFileSync(resolved, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    if (!allowedKeys.has(key) || process.env[key] !== undefined) continue;

    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

/**
 * Preloads existing MySQL parent IDs concurrently so `--only=<subset>` incremental runs
 * resolve foreign keys against already-migrated records cleanly.
 */
async function preloadExistingMySqlState(ctx: MigrationContext): Promise<void> {
  const [
    roles,
    users,
    clients,
    employees,
    projects,
    tasks,
    quotes,
    agreements,
    invoices,
    tickets,
    vaultFolders,
    vaultCredentials,
    noteFolders,
    notes,
    domains,
    generators,
  ] = await Promise.all([
    ctx.prisma.role.findMany({ select: { id: true, slug: true } }),
    ctx.prisma.user.findMany({ select: { id: true, name: true, email: true } }),
    ctx.prisma.client.findMany({ select: { id: true } }),
    ctx.prisma.employee.findMany({ select: { id: true } }),
    ctx.prisma.project.findMany({ select: { id: true } }),
    ctx.prisma.task.findMany({ select: { id: true } }),
    ctx.prisma.quote.findMany({ select: { id: true } }),
    ctx.prisma.agreement.findMany({ select: { id: true } }),
    ctx.prisma.invoice.findMany({ select: { id: true } }),
    ctx.prisma.ticket.findMany({ select: { id: true } }),
    ctx.prisma.vaultFolder.findMany({ select: { id: true } }),
    ctx.prisma.vaultCredential.findMany({ select: { id: true } }),
    ctx.prisma.noteFolder.findMany({ select: { id: true } }),
    ctx.prisma.note.findMany({ select: { id: true } }),
    ctx.prisma.clientDomain.findMany({ select: { id: true } }),
    ctx.prisma.generator.findMany({ select: { id: true } }),
  ]);

  for (const r of roles) ctx.roleSlugToId.set(r.slug, r.id);
  for (const u of users) {
    ctx.userIds.add(u.id);
    ctx.userLookup.push({ id: u.id, name: u.name, email: u.email.toLowerCase() });
  }
  for (const c of clients) ctx.clientIds.add(c.id);
  for (const e of employees) ctx.employeeIds.add(e.id);
  for (const p of projects) ctx.projectIds.add(p.id);
  for (const t of tasks) ctx.taskIds.add(t.id);
  for (const q of quotes) ctx.quoteIds.add(q.id);
  for (const a of agreements) ctx.agreementIds.add(a.id);
  for (const i of invoices) ctx.invoiceIds.add(i.id);
  for (const tk of tickets) ctx.ticketIds.add(tk.id);
  for (const vf of vaultFolders) ctx.vaultFolderIds.add(vf.id);
  for (const vc of vaultCredentials) ctx.vaultCredentialIds.add(vc.id);
  for (const nf of noteFolders) ctx.noteFolderIds.add(nf.id);
  for (const n of notes) ctx.noteIds.add(n.id);
  for (const d of domains) ctx.domainIds.add(d.id);
  for (const g of generators) ctx.generatorIds.add(g.id);
}

async function main(): Promise<void> {
  const options = parseMigrationCliArgs(process.argv.slice(2));
  if (options.showHelp) {
    printHelp();
    return;
  }

  const startMs = Date.now();

  // Load isolated migration credentials first (never reads NEXT_PUBLIC_SUPABASE_*)
  const envLoaded = loadEnvFileIfExists(options.envFile);
  loadDatabaseFallbackFromDotEnv(".env.local");
  loadDatabaseFallbackFromDotEnv(".env");

  const sourceUrl = process.env.SOURCE_SUPABASE_URL?.trim();
  const sourceServiceRoleKey = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  const missingVars: string[] = [];
  if (!sourceUrl) missingVars.push("SOURCE_SUPABASE_URL");
  if (!sourceServiceRoleKey) missingVars.push("SOURCE_SUPABASE_SERVICE_ROLE_KEY");
  if (!databaseUrl) missingVars.push("DATABASE_URL");

  if (missingVars.length > 0) {
    console.error(
      `\n[ERROR] Missing required environment variable(s): ${missingVars.join(", ")}`
    );
    console.error(
      `Env file "${options.envFile}" ${envLoaded ? "was loaded" : "was not found"}.`
    );
    console.error(
      `Copy ".env.migration.example" to ".env.migration" and fill in SOURCE_SUPABASE_URL and SOURCE_SUPABASE_SERVICE_ROLE_KEY.`
    );
    console.error(`Run with --help for usage examples.\n`);
    process.exitCode = 1;
    return;
  }

  const rawTempPassword =
    options.tempPassword ?? process.env.MIGRATION_TEMP_PASSWORD?.trim() ?? null;
  let tempPasswordHash: string | null = null;
  if (rawTempPassword) {
    if (rawTempPassword.length < 8) {
      console.error(
        "\n[ERROR] --temp-password / MIGRATION_TEMP_PASSWORD must be at least 8 characters long.\n"
      );
      process.exitCode = 1;
      return;
    }
    tempPasswordHash = await hashPassword(rawTempPassword);
  } else if (options.groups.has("users") && !options.dryRun) {
    console.log(
      "[INFO] No --temp-password / MIGRATION_TEMP_PASSWORD set: newly imported users will not get a credential password (existing Better Auth passwords are preserved)."
    );
  }

  const supabase = createClient(sourceUrl as string, sourceServiceRoleKey as string, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const prisma = new PrismaClient();

  const ctx: MigrationContext = {
    supabase,
    prisma,
    options,
    tempPasswordHash,
    stats: [],
    warnings: [],
    roleSlugToId: new Map(),
    userIds: new Set(),
    userLookup: [],
    clientIds: new Set(),
    employeeIds: new Set(),
    projectIds: new Set(),
    taskIds: new Set(),
    quoteIds: new Set(),
    agreementIds: new Set(),
    invoiceIds: new Set(),
    ticketIds: new Set(),
    vaultFolderIds: new Set(),
    vaultCredentialIds: new Set(),
    noteFolderIds: new Set(),
    noteIds: new Set(),
    domainIds: new Set(),
    generatorIds: new Set(),
    pendingUserClientLinks: [],
    supabaseClientsById: new Map(),
    supabaseVaultFolderRows: [],
    workspaceLogoUrl: null,
    pendingVaultAttachments: [],
    pendingNoteAudios: [],
  };

  try {
    console.log(
      `\nStarting Supabase -> MySQL migration (${options.dryRun ? "DRY RUN" : "LIVE UPSERT"})`
    );
    console.log(`Selected groups: ${Array.from(options.groups).join(", ")}`);
    if (options.withFiles) {
      console.log("Storage file sync: ENABLED (--with-files)");
    }

    await preloadExistingMySqlState(ctx);

    const runners: ReadonlyArray<{
      group: MigrationGroup;
      label: string;
      run: (c: MigrationContext) => Promise<void>;
    }> = [
      { group: "workspace", label: "Workspace Settings", run: migrateWorkspaceSettings },
      { group: "users", label: "Users, Roles & Permissions", run: migrateUsersAndRbac },
      { group: "clients", label: "Clients & Vault Split", run: migrateClients },
      { group: "hr", label: "HR, Attendance, Leave & Payroll", run: migrateHr },
      { group: "delivery", label: "Projects, Tasks & Support Tickets", run: migrateDelivery },
      { group: "finance", label: "Leads, Agreements, Quotes, Invoices & Transactions", run: migrateFinance },
      { group: "vault", label: "Vault Folders, Credentials & Audit Logs", run: migrateVault },
      { group: "notes", label: "Notes, Folders & Sharing", run: migrateNotes },
      { group: "ops", label: "Domains, Reminders, Generators & Notifications", run: migrateOps },
    ];

    for (const step of runners) {
      if (!options.groups.has(step.group)) continue;
      console.log(`  -> [${step.group}] ${step.label}...`);
      await step.run(ctx);
    }

    if (options.withFiles) {
      console.log("  -> [files] Supabase Storage -> LocalDiskStorageProvider...");
      await migrateStorageFiles(ctx);
    }

    printSummaryReport(ctx, Date.now() - startMs);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error("\n[FATAL] Migration failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
