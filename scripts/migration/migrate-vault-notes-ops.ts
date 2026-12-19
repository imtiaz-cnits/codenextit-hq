import {
  Prisma,
  type GeneratorFuelType,
  type GeneratorStatus,
  type SharePermissionLevel,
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
  asString,
  asUuid,
  fetchAllRows,
  normalizeEnum,
  recordStat,
  topologicalSortByParent,
} from "./utils";
import type { MigrationContext, RowRecord } from "./types";

const SHARE_PERMISSIONS: readonly SharePermissionLevel[] = ["VIEW", "EDIT"];
const SHARE_PERMISSION_ALIASES: Record<string, SharePermissionLevel> = {
  read: "VIEW",
  viewer: "VIEW",
  write: "EDIT",
  editor: "EDIT",
  admin: "EDIT",
};

const FUEL_TYPES: readonly GeneratorFuelType[] = ["DIESEL", "OCTANE", "PETROL"];
const GENERATOR_STATUSES: readonly GeneratorStatus[] = [
  "ACTIVE",
  "MAINTENANCE",
  "STANDBY",
  "BROKEN",
];
const GENERATOR_STATUS_ALIASES: Record<string, GeneratorStatus> = {
  running: "ACTIVE",
  idle: "STANDBY",
  inactive: "STANDBY",
  repair: "MAINTENANCE",
  down: "BROKEN",
};

function guardFk(id: string | null, known: Set<string>): string | null {
  return id && known.has(id) ? id : null;
}

/**
 * Migrates Vault tables decoupled from `clients`:
 * - `VaultFolder` (topologically sorted parent-first; includes all `is_vault_folder=true` rows
 *   AND any non-vault client referenced by `credentials` / `folder_access` / `parent_id`)
 * - `VaultCredential` (preserving `encrypted_password` ciphertext VERBATIM)
 * - `VaultCredentialAccess`, `VaultFolderAccess`, `VaultAuditLog`
 */
export async function migrateVault(ctx: MigrationContext): Promise<void> {
  const needsClientFetch = ctx.supabaseClientsById.size === 0;

  const [credsRes, credAccessRes, folderAccessRes, auditRes, clientsFallbackRes] =
    await Promise.all([
      fetchAllRows(ctx.supabase, "credentials", "created_at"),
      fetchAllRows(ctx.supabase, "credential_access"),
      fetchAllRows(ctx.supabase, "folder_access"),
      fetchAllRows(ctx.supabase, "credential_audit_logs", "created_at"),
      needsClientFetch
        ? fetchAllRows(ctx.supabase, "clients", "created_at")
        : Promise.resolve({ rows: [] as RowRecord[], missing: false }),
    ]);

  for (const [label, res] of [
    ["credentials", credsRes],
    ["credential_access", credAccessRes],
    ["folder_access", folderAccessRes],
    ["credential_audit_logs", auditRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  if (needsClientFetch) {
    for (const row of clientsFallbackRes.rows) {
      const id = asUuid(row.id);
      if (!id) continue;
      ctx.supabaseClientsById.set(id, row);
      if (asBoolean(row.is_vault_folder, false)) {
        ctx.supabaseVaultFolderRows.push(row);
      }
    }
  }

  // Build unified set of VaultFolder candidates:
  // 1) All explicit `is_vault_folder === true` rows
  // 2) Any non-vault `clients` row referenced by credentials.client_id, folder_access.client_id, or parent_id
  const folderCandidates = new Map<string, RowRecord>();
  for (const vf of ctx.supabaseVaultFolderRows) {
    const id = asUuid(vf.id);
    if (id) folderCandidates.set(id, vf);
  }

  const referencedFolderIds = new Set<string>();
  for (const c of credsRes.rows) {
    const fid = asUuid(c.client_id ?? c.folder_id);
    if (fid) referencedFolderIds.add(fid);
  }
  for (const fa of folderAccessRes.rows) {
    const fid = asUuid(fa.client_id ?? fa.folder_id);
    if (fid) referencedFolderIds.add(fid);
  }
  for (const vf of folderCandidates.values()) {
    const pid = asUuid(vf.parent_id);
    if (pid) referencedFolderIds.add(pid);
  }

  let linkedClientFolders = 0;
  for (const refId of referencedFolderIds) {
    if (folderCandidates.has(refId)) continue;
    const clientRow = ctx.supabaseClientsById.get(refId);
    if (clientRow) {
      folderCandidates.set(refId, clientRow);
      linkedClientFolders += 1;
    }
  }

  // Pull in any parent chain ancestors of newly added client-linked folders
  let addedAncestor = true;
  while (addedAncestor) {
    addedAncestor = false;
    for (const row of Array.from(folderCandidates.values())) {
      const pid = asUuid(row.parent_id);
      if (pid && !folderCandidates.has(pid) && ctx.supabaseClientsById.has(pid)) {
        folderCandidates.set(pid, ctx.supabaseClientsById.get(pid) as RowRecord);
        addedAncestor = true;
      }
    }
  }

  // 1. VaultFolders (parent-first topological sort)
  const sortedFolders = topologicalSortByParent(Array.from(folderCandidates.values()), "id", "parent_id");
  let vfUpserted = 0;
  let vfSkipped = 0;

  for (const row of sortedFolders) {
    const id = asUuid(row.id);
    if (!id) {
      vfSkipped += 1;
      continue;
    }

    const rawParentId = asUuid(row.parent_id);
    const parentId =
      rawParentId && rawParentId !== id && ctx.vaultFolderIds.has(rawParentId)
        ? rawParentId
        : null;
    const isPureVaultFolder = asBoolean(row.is_vault_folder, false);
    const clientId = !isPureVaultFolder && ctx.clientIds.has(id) ? id : null;
    const name = asClippedString(row.company_name ?? row.name, "Vault Folder", 191);
    const isSystem = name.toLowerCase() === "internal settings";
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      name,
      parentId,
      clientId,
      isSystem,
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.vaultFolder.upsert({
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

    ctx.vaultFolderIds.add(id);
    vfUpserted += 1;
  }

  recordStat(ctx, {
    table: "vault_folders",
    sourceRows: sortedFolders.length,
    upserted: vfUpserted,
    skipped: vfSkipped,
    note:
      linkedClientFolders > 0
        ? `includes ${linkedClientFolders} client-linked folder(s)`
        : undefined,
  });

  // 2. VaultCredentials (preserve `encrypted_password` ciphertext verbatim)
  let credUpserted = 0;
  let credSkipped = 0;
  for (const row of credsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      credSkipped += 1;
      continue;
    }

    // Do NOT trim or mutate ciphertext!
    const encryptedPassword =
      typeof row.encrypted_password === "string" ? row.encrypted_password : "";

    const rawFolderId = asUuid(row.client_id ?? row.folder_id);
    const folderId = guardFk(rawFolderId, ctx.vaultFolderIds);
    if (rawFolderId && !folderId) {
      addWarning(
        ctx,
        `credentials ${id} references unknown folder/client_id ${rawFolderId}; imported with folderId = null.`
      );
    }

    const customFields: Prisma.InputJsonValue | typeof Prisma.DbNull =
      row.custom_fields !== null && row.custom_fields !== undefined
        ? asJsonValue(row.custom_fields, [])
        : Prisma.DbNull;

    const fileUrl = asNullableString(row.file_url);
    if (fileUrl) {
      ctx.pendingVaultAttachments.push({
        entityId: id,
        sourceUrl: fileUrl,
        originalName: asNullableString(row.file_name),
      });
    }

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      folderId,
      title: asClippedString(row.title, "Untitled Credential", 191),
      category: asClippedString(row.category, "other", 80),
      url: asNullableString(row.url, 512),
      username: asNullableString(row.username, 191),
      encryptedPassword,
      notes: typeof row.notes === "string" ? row.notes : null,
      customFields,
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.vaultCredential.upsert({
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

    ctx.vaultCredentialIds.add(id);
    credUpserted += 1;
  }
  recordStat(ctx, {
    table: "vault_credentials",
    sourceRows: credsRes.rows.length,
    upserted: credUpserted,
    skipped: credSkipped,
    note: "ciphertext preserved verbatim",
  });

  // 3. VaultCredentialAccess
  let caUpserted = 0;
  let caSkipped = 0;
  for (const row of credAccessRes.rows) {
    const credentialId = asUuid(row.credential_id);
    const userId = asUuid(row.staff_id ?? row.user_id);
    if (
      !credentialId ||
      !userId ||
      !ctx.vaultCredentialIds.has(credentialId) ||
      !ctx.userIds.has(userId)
    ) {
      caSkipped += 1;
      continue;
    }

    const permissionLevel = normalizeEnum(
      row.permission_level,
      SHARE_PERMISSIONS,
      "VIEW",
      SHARE_PERMISSION_ALIASES
    );
    const id = asUuid(row.id);

    if (!ctx.options.dryRun) {
      await ctx.prisma.vaultCredentialAccess.upsert({
        where: { credentialId_userId: { credentialId, userId } },
        update: { permissionLevel },
        create: {
          ...(id ? { id } : {}),
          credentialId,
          userId,
          permissionLevel,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    caUpserted += 1;
  }
  recordStat(ctx, {
    table: "vault_credential_access",
    sourceRows: credAccessRes.rows.length,
    upserted: caUpserted,
    skipped: caSkipped,
  });

  // 4. VaultFolderAccess
  let faUpserted = 0;
  let faSkipped = 0;
  for (const row of folderAccessRes.rows) {
    const folderId = asUuid(row.client_id ?? row.folder_id);
    const userId = asUuid(row.user_id ?? row.staff_id);
    if (!folderId || !userId || !ctx.vaultFolderIds.has(folderId) || !ctx.userIds.has(userId)) {
      faSkipped += 1;
      continue;
    }

    const permissionLevel = normalizeEnum(
      row.permission_level,
      SHARE_PERMISSIONS,
      "VIEW",
      SHARE_PERMISSION_ALIASES
    );
    const id = asUuid(row.id);

    if (!ctx.options.dryRun) {
      await ctx.prisma.vaultFolderAccess.upsert({
        where: { folderId_userId: { folderId, userId } },
        update: { permissionLevel },
        create: {
          ...(id ? { id } : {}),
          folderId,
          userId,
          permissionLevel,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    faUpserted += 1;
  }
  recordStat(ctx, {
    table: "vault_folder_access",
    sourceRows: folderAccessRes.rows.length,
    upserted: faUpserted,
    skipped: faSkipped,
  });

  // 5. VaultAuditLog
  let alUpserted = 0;
  let alSkipped = 0;
  for (const row of auditRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      alSkipped += 1;
      continue;
    }

    const payload = {
      credentialId: guardFk(asUuid(row.credential_id), ctx.vaultCredentialIds),
      userId: guardFk(asUuid(row.user_id ?? row.staff_id), ctx.userIds),
      action: asClippedString(row.action, "view", 32),
      ipAddress: asNullableString(row.ip_address, 64),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.vaultAuditLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    alUpserted += 1;
  }
  recordStat(ctx, {
    table: "vault_audit_logs",
    sourceRows: auditRes.rows.length,
    upserted: alUpserted,
    skipped: alSkipped,
  });
}

/**
 * Migrates Collaborative Notes tables:
 * note_folders (parent-first topological sort), notes, note_access, note_folder_access.
 */
export async function migrateNotes(ctx: MigrationContext): Promise<void> {
  const [foldersRes, notesRes, noteAccessRes, folderAccessRes] = await Promise.all([
    fetchAllRows(ctx.supabase, "note_folders", "created_at"),
    fetchAllRows(ctx.supabase, "notes", "created_at"),
    fetchAllRows(ctx.supabase, "note_access"),
    fetchAllRows(ctx.supabase, "note_folder_access"),
  ]);

  for (const [label, res] of [
    ["note_folders", foldersRes],
    ["notes", notesRes],
    ["note_access", noteAccessRes],
    ["note_folder_access", folderAccessRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  // 1. NoteFolders (parent-first topological sort)
  const sortedNoteFolders = topologicalSortByParent(foldersRes.rows, "id", "parent_id");
  let nfUpserted = 0;
  let nfSkipped = 0;

  for (const row of sortedNoteFolders) {
    const id = asUuid(row.id);
    if (!id) {
      nfSkipped += 1;
      continue;
    }

    const rawParentId = asUuid(row.parent_id);
    const parentId =
      rawParentId && rawParentId !== id && ctx.noteFolderIds.has(rawParentId)
        ? rawParentId
        : null;
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      name: asClippedString(row.name, "Untitled Folder", 191),
      parentId,
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      createdById: guardFk(asUuid(row.created_by ?? row.user_id), ctx.userIds),
      isPinned: asBoolean(row.is_pinned, false),
      isFavorite: asBoolean(row.is_favorite, false),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.noteFolder.upsert({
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

    ctx.noteFolderIds.add(id);
    nfUpserted += 1;
  }
  recordStat(ctx, {
    table: "note_folders",
    sourceRows: foldersRes.rows.length,
    upserted: nfUpserted,
    skipped: nfSkipped,
  });

  // 2. Notes
  let noteUpserted = 0;
  let noteSkipped = 0;
  for (const row of notesRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      noteSkipped += 1;
      continue;
    }

    const audioUrl = asNullableString(row.audio_url);
    if (audioUrl) {
      ctx.pendingNoteAudios.push({
        entityId: id,
        sourceUrl: audioUrl,
        originalName: null,
      });
    }

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      title: asClippedString(row.title, "Untitled Note", 255),
      content: typeof row.content === "string" ? row.content : asString(row.content, ""),
      folderId: guardFk(asUuid(row.folder_id), ctx.noteFolderIds),
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      audioUrl,
      createdById: guardFk(asUuid(row.created_by ?? row.user_id), ctx.userIds),
      isPinned: asBoolean(row.is_pinned, false),
      isFavorite: asBoolean(row.is_favorite, false),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.note.upsert({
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

    ctx.noteIds.add(id);
    noteUpserted += 1;
  }
  recordStat(ctx, {
    table: "notes",
    sourceRows: notesRes.rows.length,
    upserted: noteUpserted,
    skipped: noteSkipped,
  });

  // 3. NoteAccess
  let naUpserted = 0;
  let naSkipped = 0;
  for (const row of noteAccessRes.rows) {
    const noteId = asUuid(row.note_id);
    const userId = asUuid(row.staff_id ?? row.user_id);
    if (!noteId || !userId || !ctx.noteIds.has(noteId) || !ctx.userIds.has(userId)) {
      naSkipped += 1;
      continue;
    }

    const permissionLevel = normalizeEnum(
      row.permission_level,
      SHARE_PERMISSIONS,
      "VIEW",
      SHARE_PERMISSION_ALIASES
    );
    const id = asUuid(row.id);

    if (!ctx.options.dryRun) {
      await ctx.prisma.noteAccess.upsert({
        where: { noteId_userId: { noteId, userId } },
        update: { permissionLevel },
        create: {
          ...(id ? { id } : {}),
          noteId,
          userId,
          permissionLevel,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    naUpserted += 1;
  }
  recordStat(ctx, {
    table: "note_access",
    sourceRows: noteAccessRes.rows.length,
    upserted: naUpserted,
    skipped: naSkipped,
  });

  // 4. NoteFolderAccess
  let nfaUpserted = 0;
  let nfaSkipped = 0;
  for (const row of folderAccessRes.rows) {
    const folderId = asUuid(row.folder_id);
    const userId = asUuid(row.staff_id ?? row.user_id);
    if (!folderId || !userId || !ctx.noteFolderIds.has(folderId) || !ctx.userIds.has(userId)) {
      nfaSkipped += 1;
      continue;
    }

    const permissionLevel = normalizeEnum(
      row.permission_level,
      SHARE_PERMISSIONS,
      "VIEW",
      SHARE_PERMISSION_ALIASES
    );
    const id = asUuid(row.id);

    if (!ctx.options.dryRun) {
      await ctx.prisma.noteFolderAccess.upsert({
        where: { folderId_userId: { folderId, userId } },
        update: { permissionLevel },
        create: {
          ...(id ? { id } : {}),
          folderId,
          userId,
          permissionLevel,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    nfaUpserted += 1;
  }
  recordStat(ctx, {
    table: "note_folder_access",
    sourceRows: folderAccessRes.rows.length,
    upserted: nfaUpserted,
    skipped: nfaSkipped,
  });
}

/**
 * Migrates Operations tables:
 * client_domains, recurring_reminders, generators, generator_run_logs,
 * generator_refueling_logs, generator_maintenance_logs, notifications.
 */
export async function migrateOps(ctx: MigrationContext): Promise<void> {
  const [
    domainsRes,
    remindersRes,
    generatorsRes,
    runLogsRes,
    refuelLogsRes,
    maintLogsRes,
    notificationsRes,
  ] = await Promise.all([
    fetchAllRows(ctx.supabase, "client_domains", "created_at"),
    fetchAllRows(ctx.supabase, "recurring_reminders", "created_at"),
    fetchAllRows(ctx.supabase, "generators", "created_at"),
    fetchAllRows(ctx.supabase, "generator_run_logs", "created_at"),
    fetchAllRows(ctx.supabase, "generator_refueling_logs", "created_at"),
    fetchAllRows(ctx.supabase, "generator_maintenance_logs", "created_at"),
    fetchAllRows(ctx.supabase, "notifications", "created_at"),
  ]);

  for (const [label, res] of [
    ["client_domains", domainsRes],
    ["recurring_reminders", remindersRes],
    ["generators", generatorsRes],
    ["generator_run_logs", runLogsRes],
    ["generator_refueling_logs", refuelLogsRes],
    ["generator_maintenance_logs", maintLogsRes],
    ["notifications", notificationsRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  // 1. ClientDomains
  let domUpserted = 0;
  let domSkipped = 0;
  for (const row of domainsRes.rows) {
    const id = asUuid(row.id);
    const renewalDate = asDateOnly(row.renewal_date ?? row.expiry_date);
    if (!id || !renewalDate) {
      domSkipped += 1;
      if (id && !renewalDate) {
        addWarning(ctx, `client_domains ${id} missing valid renewal_date; skipped`);
      }
      continue;
    }

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      domainName: asClippedString(row.domain_name ?? row.domain, "unknown-domain", 191),
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      registrar: asNullableString(row.registrar, 120),
      renewalDate,
      reminderDays: Math.max(0, Math.round(asNumber(row.reminder_days, 30))),
      autoRenew: asBoolean(row.auto_renew, false),
      price: row.price !== null && row.price !== undefined ? asDecimal(row.price) : null,
      currency: asClippedString(row.currency, "USD", 10).toUpperCase(),
      notes: asNullableString(row.notes),
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.clientDomain.upsert({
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

    ctx.domainIds.add(id);
    domUpserted += 1;
  }
  recordStat(ctx, {
    table: "client_domains",
    sourceRows: domainsRes.rows.length,
    upserted: domUpserted,
    skipped: domSkipped,
  });

  // 2. RecurringReminders
  let remUpserted = 0;
  let remSkipped = 0;
  for (const row of remindersRes.rows) {
    const id = asUuid(row.id);
    const dueDate = asDateOnly(row.due_date ?? row.next_due_date);
    if (!id || !dueDate) {
      remSkipped += 1;
      if (id && !dueDate) {
        addWarning(ctx, `recurring_reminders ${id} missing valid due_date; skipped`);
      }
      continue;
    }

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      name: asClippedString(row.name ?? row.title, "Reminder", 191),
      category: asClippedString(row.category, "other", 64),
      provider: asNullableString(row.provider, 120),
      cost: asDecimal(row.cost ?? row.amount, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      dueDate,
      dueTime: asNullableString(row.due_time, 16),
      billingCycle: asClippedString(row.billing_cycle, "monthly", 32),
      autoRenew: asBoolean(row.auto_renew, false),
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      domainId: guardFk(asUuid(row.domain_id), ctx.domainIds),
      reminderValue: Math.max(0, Math.round(asNumber(row.reminder_value ?? row.reminder_days, 7))),
      reminderUnit: asClippedString(row.reminder_unit, "days", 16),
      notes: asNullableString(row.notes),
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.recurringReminder.upsert({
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
    remUpserted += 1;
  }
  recordStat(ctx, {
    table: "recurring_reminders",
    sourceRows: remindersRes.rows.length,
    upserted: remUpserted,
    skipped: remSkipped,
  });

  // 3. Generators
  let genUpserted = 0;
  let genSkipped = 0;
  for (const row of generatorsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      genSkipped += 1;
      continue;
    }

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      name: asClippedString(row.name, "Office Generator", 191),
      model: asNullableString(row.model, 120),
      capacity: asNullableString(row.capacity, 64),
      fuelType: normalizeEnum(row.fuel_type, FUEL_TYPES, "DIESEL"),
      fuelCapacity: asDecimal(row.fuel_capacity, 0),
      currentHours: asDecimal(row.current_hours, 0),
      status: normalizeEnum(row.status, GENERATOR_STATUSES, "ACTIVE", GENERATOR_STATUS_ALIASES),
      notes: asNullableString(row.notes),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.generator.upsert({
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

    ctx.generatorIds.add(id);
    genUpserted += 1;
  }
  recordStat(ctx, {
    table: "generators",
    sourceRows: generatorsRes.rows.length,
    upserted: genUpserted,
    skipped: genSkipped,
  });

  // 4. GeneratorRunLogs
  let rlUpserted = 0;
  let rlSkipped = 0;
  for (const row of runLogsRes.rows) {
    const id = asUuid(row.id);
    const generatorId = asUuid(row.generator_id);
    if (!id || !generatorId || !ctx.generatorIds.has(generatorId)) {
      rlSkipped += 1;
      continue;
    }

    const startedAt = asDate(row.started_at ?? row.created_at) ?? new Date();
    const date = asDateOnly(row.date ?? row.started_at) ?? asDateOnly(startedAt) ?? new Date();
    const durationMinutes =
      row.duration_minutes !== null && row.duration_minutes !== undefined
        ? Math.max(0, Math.round(asNumber(row.duration_minutes, 0)))
        : null;

    const payload = {
      generatorId,
      startedAt,
      stoppedAt: asDate(row.stopped_at),
      date,
      onTime: asClippedString(row.on_time, startedAt.toISOString().slice(11, 16), 32),
      offTime: asNullableString(row.off_time, 32),
      durationMinutes,
      operatorName: asClippedString(row.operator_name, "Operator", 120),
      signedByName: asNullableString(row.signed_by_name, 120),
      purpose: asClippedString(row.purpose, "outage", 32),
      notes: asNullableString(row.notes),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.generatorRunLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? startedAt,
        },
      });
    }
    rlUpserted += 1;
  }
  recordStat(ctx, {
    table: "generator_run_logs",
    sourceRows: runLogsRes.rows.length,
    upserted: rlUpserted,
    skipped: rlSkipped,
  });

  // 5. GeneratorRefuelingLogs
  let rfUpserted = 0;
  let rfSkipped = 0;
  for (const row of refuelLogsRes.rows) {
    const id = asUuid(row.id);
    const generatorId = asUuid(row.generator_id);
    if (!id || !generatorId || !ctx.generatorIds.has(generatorId)) {
      rfSkipped += 1;
      continue;
    }

    const refueledAt = asDate(row.refueled_at ?? row.created_at) ?? new Date();
    const payload = {
      generatorId,
      refueledAt,
      itemType: asClippedString(row.item_type, "petrol", 32),
      litersAdded: asDecimal(row.liters_added, 0),
      cost: asDecimal(row.cost, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      vendor: asNullableString(row.vendor, 120),
      notes: asNullableString(row.notes),
      loggedById: guardFk(asUuid(row.logged_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.generatorRefuelingLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? refueledAt,
        },
      });
    }
    rfUpserted += 1;
  }
  recordStat(ctx, {
    table: "generator_refueling_logs",
    sourceRows: refuelLogsRes.rows.length,
    upserted: rfUpserted,
    skipped: rfSkipped,
  });

  // 6. GeneratorMaintenanceLogs
  let mlUpserted = 0;
  let mlSkipped = 0;
  for (const row of maintLogsRes.rows) {
    const id = asUuid(row.id);
    const generatorId = asUuid(row.generator_id);
    if (!id || !generatorId || !ctx.generatorIds.has(generatorId)) {
      mlSkipped += 1;
      continue;
    }

    const serviceDate = asDateOnly(row.service_date ?? row.created_at) ?? new Date();
    const payload = {
      generatorId,
      serviceDate,
      serviceType: asClippedString(row.service_type, "Routine Maintenance", 120),
      hoursAtService:
        row.hours_at_service !== null && row.hours_at_service !== undefined
          ? asDecimal(row.hours_at_service)
          : null,
      cost: asDecimal(row.cost, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      performedBy: asNullableString(row.performed_by, 120),
      details: asNullableString(row.details ?? row.notes),
      loggedById: guardFk(asUuid(row.logged_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.generatorMaintenanceLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? serviceDate,
        },
      });
    }
    mlUpserted += 1;
  }
  recordStat(ctx, {
    table: "generator_maintenance_logs",
    sourceRows: maintLogsRes.rows.length,
    upserted: mlUpserted,
    skipped: mlSkipped,
  });

  // 7. Notifications
  let notifUpserted = 0;
  let notifSkipped = 0;
  for (const row of notificationsRes.rows) {
    const id = asUuid(row.id);
    const userId = asUuid(row.user_id);
    if (!id || !userId || !ctx.userIds.has(userId)) {
      notifSkipped += 1;
      continue;
    }

    const payload = {
      userId,
      title: asClippedString(row.title, "Notification", 191),
      body: asString(row.body ?? row.message, ""),
      type: asClippedString(row.type, "info", 32),
      link: asNullableString(row.link, 255),
      read: asBoolean(row.read ?? row.is_read, false),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.notification.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    notifUpserted += 1;
  }
  recordStat(ctx, {
    table: "notifications",
    sourceRows: notificationsRes.rows.length,
    upserted: notifUpserted,
    skipped: notifSkipped,
    note: notificationsRes.missing ? "source table not found" : undefined,
  });
}
