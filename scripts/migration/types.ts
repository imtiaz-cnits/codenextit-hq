import type { PrismaClient } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";

export type RowRecord = Record<string, unknown>;

export const ALL_MIGRATION_GROUPS = [
  "workspace",
  "users",
  "clients",
  "hr",
  "delivery",
  "finance",
  "vault",
  "notes",
  "ops",
] as const;

export type MigrationGroup = (typeof ALL_MIGRATION_GROUPS)[number];

export interface MigrationOptions {
  dryRun: boolean;
  withFiles: boolean;
  groups: Set<MigrationGroup>;
  envFile: string;
  tempPassword: string | null;
  showHelp: boolean;
}

export interface TableMigrationStat {
  table: string;
  sourceRows: number;
  upserted: number;
  skipped: number;
  note?: string;
}

export interface PendingFileLink {
  entityId: string;
  sourceUrl: string;
  originalName: string | null;
}

export interface MigrationContext {
  supabase: SupabaseClient;
  prisma: PrismaClient;
  options: MigrationOptions;
  tempPasswordHash: string | null;
  stats: TableMigrationStat[];
  warnings: string[];

  // Known parent UUID sets (populated from existing MySQL + migrated rows)
  roleSlugToId: Map<string, string>;
  userIds: Set<string>;
  userLookup: Array<{ id: string; name: string; email: string }>;
  clientIds: Set<string>;
  employeeIds: Set<string>;
  projectIds: Set<string>;
  taskIds: Set<string>;
  quoteIds: Set<string>;
  agreementIds: Set<string>;
  invoiceIds: Set<string>;
  ticketIds: Set<string>;
  vaultFolderIds: Set<string>;
  vaultCredentialIds: Set<string>;
  noteFolderIds: Set<string>;
  noteIds: Set<string>;
  domainIds: Set<string>;
  generatorIds: Set<string>;

  // Cross-phase coordination buffers
  pendingUserClientLinks: Array<{ userId: string; clientId: string }>;
  supabaseClientsById: Map<string, RowRecord>;
  supabaseVaultFolderRows: RowRecord[];
  workspaceLogoUrl: string | null;
  pendingVaultAttachments: PendingFileLink[];
  pendingNoteAudios: PendingFileLink[];
}
