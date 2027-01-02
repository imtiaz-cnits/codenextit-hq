import {
  addWarning,
  asBoolean,
  asClippedString,
  asDate,
  asDecimal,
  asNullableString,
  asNumber,
  asString,
  asUuid,
  fetchAllRows,
  recordStat,
  slugifyRole,
} from "./utils";
import type { MigrationContext, RowRecord } from "./types";

const SYSTEM_ROLE_NAMES: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  project_manager: "Project Manager",
  staff: "Staff",
  client: "Client",
};

interface MergedUserCandidate {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  image: string | null;
  designation: string | null;
  isActive: boolean;
  clientId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Migrates Supabase `workspace_settings` and `ticket_webhook_settings`
 * into the MySQL singleton `WorkspaceSetting` (singletonKey = "default").
 */
export async function migrateWorkspaceSettings(ctx: MigrationContext): Promise<void> {
  const [wsRes, whRes] = await Promise.all([
    fetchAllRows(ctx.supabase, "workspace_settings"),
    fetchAllRows(ctx.supabase, "ticket_webhook_settings"),
  ]);

  if (wsRes.error) {
    addWarning(ctx, `workspace_settings read error: ${wsRes.error}`);
  }
  if (whRes.error) {
    addWarning(ctx, `ticket_webhook_settings read error: ${whRes.error}`);
  }

  const ws = wsRes.rows[0] ?? null;
  const wh = whRes.rows[0] ?? null;
  const sourceCount = (ws ? 1 : 0) + (wh ? 1 : 0);

  if (!ws && !wh) {
    recordStat(ctx, {
      table: "workspace_settings",
      sourceRows: 0,
      upserted: 0,
      skipped: 0,
      note: wsRes.missing ? "source table not found" : "no rows",
    });
    return;
  }

  const logoUrl = ws ? asNullableString(ws.logo_url) : null;
  ctx.workspaceLogoUrl = logoUrl;

  const updateData = {
    companyName: ws ? asClippedString(ws.company_name, "CodeNext IT", 191) : "CodeNext IT",
    tagline: ws ? asNullableString(ws.tagline, 255) : null,
    address: ws ? asNullableString(ws.address) : null,
    email: ws ? asNullableString(ws.email, 191) : null,
    website: ws ? asNullableString(ws.website, 191) : null,
    phone: ws ? asNullableString(ws.phone, 64) : null,
    vatBin: ws ? asNullableString(ws.vat_bin, 100) : null,
    logoUrl,
    primaryColor: ws ? asClippedString(ws.primary_color, "#4F46E5", 32) : "#4F46E5",
    accentColor: ws ? asClippedString(ws.accent_color, "#16A34A", 32) : "#16A34A",
    footerNote: ws ? asNullableString(ws.footer_note) : null,
    paymentInstructions: ws ? asNullableString(ws.payment_instructions) : null,
    terms: ws ? asNullableString(ws.terms) : null,
    currencyCode: ws ? asClippedString(ws.currency_code, "BDT", 10).toUpperCase() : "BDT",
    vatRate: ws && ws.vat_rate !== undefined && ws.vat_rate !== null ? asDecimal(ws.vat_rate, 15) : asDecimal(15),
    timezone: ws ? asClippedString(ws.timezone, "Asia/Dhaka", 64) : "Asia/Dhaka",
    officeStart: ws ? asClippedString(ws.office_start, "11:00", 16) : "11:00",
    officeEnd: ws ? asClippedString(ws.office_end, "20:00", 16) : "20:00",
    weekendDay: ws && ws.weekend_day !== undefined && ws.weekend_day !== null ? Math.round(asNumber(ws.weekend_day, 5)) : 5,
    ticketWebhookEnabled: wh ? asBoolean(wh.enabled, false) : false,
    ticketWebhookSecret: wh ? asNullableString(wh.secret, 191) : null,
    ticketWebhookRotatedAt: wh ? asDate(wh.rotated_at) : null,
  };

  if (!ctx.options.dryRun) {
    await ctx.prisma.workspaceSetting.upsert({
      where: { singletonKey: "default" },
      update: updateData,
      create: {
        singletonKey: "default",
        ...updateData,
      },
    });
  }

  recordStat(ctx, {
    table: "workspace_settings",
    sourceRows: sourceCount,
    upserted: 1,
    skipped: 0,
    note: wh ? "merged with ticket_webhook_settings" : undefined,
  });
}

/**
 * Fetches all users from Supabase Auth Admin API using full 1000-row pagination (read-only).
 */
async function fetchAllAuthUsers(ctx: MigrationContext): Promise<RowRecord[]> {
  const allUsers: RowRecord[] = [];
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data, error } = await ctx.supabase.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      addWarning(ctx, `auth.admin.listUsers page ${page} error: ${error.message}`);
      break;
    }

    const batch = (data?.users ?? []) as unknown as RowRecord[];
    allUsers.push(...batch);
    if (batch.length < perPage) {
      break;
    }
    page += 1;
  }

  return allUsers;
}

async function ensureRoleId(
  ctx: MigrationContext,
  rawSlugOrName: string,
  preferredId?: string | null,
  explicitDisplayName?: string | null
): Promise<string | null> {
  const slug = slugifyRole(rawSlugOrName);
  if (!slug) return null;

  const cached = ctx.roleSlugToId.get(slug);
  if (cached) return cached;

  const isSystem = Object.prototype.hasOwnProperty.call(SYSTEM_ROLE_NAMES, slug);
  const displayName =
    (explicitDisplayName && explicitDisplayName.trim().slice(0, 100)) ||
    SYSTEM_ROLE_NAMES[slug] ||
    slug
      .split("_")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ")
      .slice(0, 100);

  if (ctx.options.dryRun) {
    const syntheticId = preferredId ?? `dry-role-${slug}`;
    ctx.roleSlugToId.set(slug, syntheticId);
    return syntheticId;
  }

  const role = await ctx.prisma.role.upsert({
    where: { slug },
    update: {
      name: displayName,
      ...(isSystem ? { isSystem: true } : {}),
    },
    create: {
      ...(preferredId ? { id: preferredId } : {}),
      slug,
      name: displayName,
      isSystem,
    },
  });

  ctx.roleSlugToId.set(slug, role.id);
  return role.id;
}

async function countLocalUserBusinessRecords(ctx: MigrationContext, userId: string): Promise<number> {
  const info = await ctx.prisma.user.findUnique({
    where: { id: userId },
    select: {
      employee: { select: { id: true } },
      _count: {
        select: {
          uploadedFiles: true,
          createdClients: true,
          createdQuotes: true,
          createdInvoices: true,
          verifiedPayments: true,
          recordedTransactions: true,
          founderTransactions: true,
          approvedLeaves: true,
          approvedLatePermissions: true,
          recordedSalarySheets: true,
          assignedTasks: true,
          timeLogs: true,
          createdTickets: true,
          ticketComments: true,
          createdVaultFolders: true,
          createdVaultCredentials: true,
          createdNoteFolders: true,
          createdNotes: true,
          createdDomains: true,
          createdReminders: true,
        },
      },
    },
  });

  if (!info) return 0;
  const counts = Object.values(info._count).reduce((sum, n) => sum + n, 0);
  return counts + (info.employee ? 1 : 0);
}

/**
 * Migrates Roles, Auth Users + Profiles (with safe local bootstrap reconciliation),
 * UserRoles, RolePermissions, and UserPermissions.
 */
export async function migrateUsersAndRbac(ctx: MigrationContext): Promise<void> {
  const [
    authUsers,
    profilesRes,
    customRolesRes,
    userRolesRes,
    rolePermsRes,
    userPermsRes,
  ] = await Promise.all([
    fetchAllAuthUsers(ctx),
    fetchAllRows(ctx.supabase, "profiles"),
    fetchAllRows(ctx.supabase, "custom_roles"),
    fetchAllRows(ctx.supabase, "user_roles"),
    fetchAllRows(ctx.supabase, "role_permissions"),
    fetchAllRows(ctx.supabase, "user_permissions"),
  ]);

  for (const [label, res] of [
    ["profiles", profilesRes],
    ["custom_roles", customRolesRes],
    ["user_roles", userRolesRes],
    ["role_permissions", rolePermsRes],
    ["user_permissions", userPermsRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  // 1. Ensure system roles + custom_roles exist
  for (const sysSlug of Object.keys(SYSTEM_ROLE_NAMES)) {
    await ensureRoleId(ctx, sysSlug);
  }

  let rolesUpserted = 0;
  let rolesSkipped = 0;
  for (const row of customRolesRes.rows) {
    const rawName = asString(row.name || row.slug).trim();
    const rawSlug = asString(row.slug || row.name).trim();
    if (!rawSlug) {
      rolesSkipped += 1;
      continue;
    }
    const id = asUuid(row.id);
    const ensured = await ensureRoleId(ctx, rawSlug, id, rawName || null);
    if (ensured) rolesUpserted += 1;
    else rolesSkipped += 1;
  }
  recordStat(ctx, {
    table: "roles (custom_roles)",
    sourceRows: customRolesRes.rows.length,
    upserted: rolesUpserted,
    skipped: rolesSkipped,
    note: customRolesRes.missing ? "source table not found" : undefined,
  });

  // 2. Merge Supabase auth.users + public.profiles
  const mergedMap = new Map<string, MergedUserCandidate>();

  for (const authRow of authUsers) {
    const id = asUuid(authRow.id);
    if (!id) continue;

    const emailRaw = asNullableString(authRow.email, 191)?.toLowerCase();
    const email = emailRaw || `${id}@migrated.codenextit.local`;
    if (!emailRaw) {
      addWarning(ctx, `auth.users ${id} has no email; assigned placeholder ${email}`);
    }

    const meta =
      authRow.user_metadata && typeof authRow.user_metadata === "object"
        ? (authRow.user_metadata as RowRecord)
        : {};
    const nameFromMeta = asNullableString(meta.full_name ?? meta.name, 191);
    const fallbackName = email.split("@")[0] || "Staff Member";
    const bannedUntil = asDate(authRow.banned_until);
    const isBanned = bannedUntil !== null && bannedUntil.getTime() > Date.now();
    const createdAt = asDate(authRow.created_at) ?? new Date();
    const updatedAt = asDate(authRow.updated_at) ?? createdAt;

    mergedMap.set(id, {
      id,
      email,
      name: asClippedString(nameFromMeta ?? fallbackName, "Staff Member", 191),
      emailVerified: Boolean(authRow.email_confirmed_at || authRow.confirmed_at),
      image: asNullableString(meta.avatar_url ?? meta.picture),
      designation: asNullableString(meta.designation, 120),
      isActive: !isBanned,
      clientId: null,
      createdAt,
      updatedAt,
    });
  }

  for (const profileRow of profilesRes.rows) {
    const id = asUuid(profileRow.id);
    if (!id) continue;

    const existing = mergedMap.get(id);
    const profileEmail = asNullableString(profileRow.email, 191)?.toLowerCase() ?? null;
    const profileName = asNullableString(profileRow.full_name ?? profileRow.name, 191);
    const profileImage = asNullableString(profileRow.avatar_url);
    const profileDesignation = asNullableString(profileRow.designation, 120);
    const profileClientId = asUuid(profileRow.client_id);

    if (existing) {
      if (profileName) existing.name = profileName;
      if (profileEmail && existing.email.endsWith("@migrated.codenextit.local")) {
        existing.email = profileEmail;
      }
      if (profileImage) existing.image = profileImage;
      if (profileDesignation) existing.designation = profileDesignation;
      if (profileClientId) existing.clientId = profileClientId;
    } else {
      const email = profileEmail || `${id}@migrated.codenextit.local`;
      if (!profileEmail) {
        addWarning(ctx, `profiles ${id} not found in auth.users and has no email; using ${email}`);
      }
      const createdAt = asDate(profileRow.created_at) ?? new Date();
      const updatedAt = asDate(profileRow.updated_at) ?? createdAt;
      mergedMap.set(id, {
        id,
        email,
        name: asClippedString(profileName ?? email.split("@")[0], "Staff Member", 191),
        emailVerified: true,
        image: profileImage,
        designation: profileDesignation,
        isActive: true,
        clientId: profileClientId,
        createdAt,
        updatedAt,
      });
    }
  }

  // Load current MySQL users to detect local bootstrap email collisions
  const existingMysqlUsers = await ctx.prisma.user.findMany({
    select: { id: true, email: true },
  });
  const existingByEmail = new Map<string, string>();
  for (const u of existingMysqlUsers) {
    existingByEmail.set(u.email.toLowerCase(), u.id);
  }

  let usersUpserted = 0;
  let usersSkipped = 0;
  let reconciledCount = 0;
  let tempAccountsCreated = 0;

  for (const candidate of mergedMap.values()) {
    const emailLower = candidate.email.toLowerCase();
    const existingIdForEmail = existingByEmail.get(emailLower);

    if (candidate.clientId) {
      ctx.pendingUserClientLinks.push({
        userId: candidate.id,
        clientId: candidate.clientId,
      });
    }

    const immediateClientId =
      candidate.clientId && ctx.clientIds.has(candidate.clientId) ? candidate.clientId : null;

    // Handle local bootstrap super_admin with same email but different local UUID
    if (existingIdForEmail && existingIdForEmail !== candidate.id) {
      const bizCount = await countLocalUserBusinessRecords(ctx, existingIdForEmail);
      if (bizCount > 0) {
        addWarning(
          ctx,
          `Email collision for ${emailLower}: local user ${existingIdForEmail} already owns ${bizCount} business record(s); skipped replacing with Supabase UUID ${candidate.id}.`
        );
        usersSkipped += 1;
        continue;
      }

      reconciledCount += 1;
      if (ctx.options.dryRun) {
        addWarning(
          ctx,
          `[dry-run] Would reconcile local bootstrap user ${emailLower} (${existingIdForEmail} -> ${candidate.id}) while preserving Better Auth credential password.`
        );
        ctx.userIds.add(candidate.id);
        ctx.userLookup.push({ id: candidate.id, name: candidate.name, email: emailLower });
        usersUpserted += 1;
        continue;
      }

      await ctx.prisma.$transaction(async (tx) => {
        const [oldAccounts, oldRoles] = await Promise.all([
          tx.account.findMany({ where: { userId: existingIdForEmail } }),
          tx.userRole.findMany({ where: { userId: existingIdForEmail } }),
        ]);

        // Cascade deletes old sessions, accounts, roles, permissions for the empty bootstrap user
        await tx.user.delete({ where: { id: existingIdForEmail } });

        await tx.user.create({
          data: {
            id: candidate.id,
            name: candidate.name,
            email: emailLower,
            emailVerified: candidate.emailVerified,
            image: candidate.image,
            designation: candidate.designation,
            isActive: candidate.isActive,
            clientId: immediateClientId,
            createdAt: candidate.createdAt,
            updatedAt: candidate.updatedAt,
          },
        });

        for (const acc of oldAccounts) {
          await tx.account.create({
            data: {
              userId: candidate.id,
              accountId: acc.providerId === "credential" ? candidate.id : acc.accountId,
              providerId: acc.providerId,
              accessToken: acc.accessToken,
              refreshToken: acc.refreshToken,
              idToken: acc.idToken,
              accessTokenExpiresAt: acc.accessTokenExpiresAt,
              refreshTokenExpiresAt: acc.refreshTokenExpiresAt,
              scope: acc.scope,
              password: acc.password,
            },
          });
        }

        for (const ur of oldRoles) {
          await tx.userRole.upsert({
            where: { userId_roleId: { userId: candidate.id, roleId: ur.roleId } },
            update: {},
            create: { userId: candidate.id, roleId: ur.roleId },
          });
        }
      });

      ctx.userIds.delete(existingIdForEmail);
      existingByEmail.set(emailLower, candidate.id);
      ctx.userIds.add(candidate.id);
      ctx.userLookup.push({ id: candidate.id, name: candidate.name, email: emailLower });
      usersUpserted += 1;
      continue;
    }

    if (!ctx.options.dryRun) {
      await ctx.prisma.user.upsert({
        where: { id: candidate.id },
        update: {
          name: candidate.name,
          email: emailLower,
          emailVerified: candidate.emailVerified,
          image: candidate.image,
          designation: candidate.designation,
          isActive: candidate.isActive,
          ...(immediateClientId ? { clientId: immediateClientId } : {}),
        },
        create: {
          id: candidate.id,
          name: candidate.name,
          email: emailLower,
          emailVerified: candidate.emailVerified,
          image: candidate.image,
          designation: candidate.designation,
          isActive: candidate.isActive,
          clientId: immediateClientId,
          createdAt: candidate.createdAt,
          updatedAt: candidate.updatedAt,
        },
      });

      // Provision Better Auth credential Account ONLY if missing (never overwrite existing password)
      if (ctx.tempPasswordHash) {
        const existingCred = await ctx.prisma.account.findFirst({
          where: { userId: candidate.id, providerId: "credential" },
          select: { id: true },
        });
        if (!existingCred) {
          await ctx.prisma.account.create({
            data: {
              userId: candidate.id,
              accountId: candidate.id,
              providerId: "credential",
              password: ctx.tempPasswordHash,
            },
          });
          tempAccountsCreated += 1;
        }
      }
    }

    existingByEmail.set(emailLower, candidate.id);
    ctx.userIds.add(candidate.id);
    ctx.userLookup.push({ id: candidate.id, name: candidate.name, email: emailLower });
    usersUpserted += 1;
  }

  const userNotes: string[] = [];
  if (reconciledCount > 0) userNotes.push(`reconciled ${reconciledCount} local bootstrap user(s)`);
  if (tempAccountsCreated > 0) userNotes.push(`created ${tempAccountsCreated} credential account(s)`);

  recordStat(ctx, {
    table: "users (auth + profiles)",
    sourceRows: mergedMap.size,
    upserted: usersUpserted,
    skipped: usersSkipped,
    note: userNotes.join("; ") || undefined,
  });

  // 3. UserRoles
  let urUpserted = 0;
  let urSkipped = 0;
  for (const row of userRolesRes.rows) {
    const userId = asUuid(row.user_id);
    const rawRole = asString(row.role || row.role_name).trim();
    if (!userId || !rawRole || !ctx.userIds.has(userId)) {
      urSkipped += 1;
      if (userId && !ctx.userIds.has(userId)) {
        addWarning(ctx, `user_roles orphan user_id ${userId} (role=${rawRole}) skipped`);
      }
      continue;
    }

    const roleId = await ensureRoleId(ctx, rawRole);
    if (!roleId) {
      urSkipped += 1;
      continue;
    }

    if (!ctx.options.dryRun) {
      await ctx.prisma.userRole.upsert({
        where: { userId_roleId: { userId, roleId } },
        update: {},
        create: {
          ...(asUuid(row.id) ? { id: asUuid(row.id) as string } : {}),
          userId,
          roleId,
        },
      });
    }
    urUpserted += 1;
  }
  recordStat(ctx, {
    table: "user_roles",
    sourceRows: userRolesRes.rows.length,
    upserted: urUpserted,
    skipped: urSkipped,
  });

  // 4. RolePermissions
  let rpUpserted = 0;
  let rpSkipped = 0;
  for (const row of rolePermsRes.rows) {
    const rawRole = asString(row.role || row.role_name).trim();
    const moduleKey = asClippedString(row.module_name ?? row.module_key ?? row.module, "", 100);
    if (!rawRole || !moduleKey) {
      rpSkipped += 1;
      continue;
    }
    const roleId = await ensureRoleId(ctx, rawRole);
    if (!roleId) {
      rpSkipped += 1;
      continue;
    }
    const isEnabled = asBoolean(row.is_enabled, true);
    if (!ctx.options.dryRun) {
      await ctx.prisma.rolePermission.upsert({
        where: { roleId_moduleKey: { roleId, moduleKey } },
        update: { isEnabled },
        create: {
          ...(asUuid(row.id) ? { id: asUuid(row.id) as string } : {}),
          roleId,
          moduleKey,
          isEnabled,
        },
      });
    }
    rpUpserted += 1;
  }
  recordStat(ctx, {
    table: "role_permissions",
    sourceRows: rolePermsRes.rows.length,
    upserted: rpUpserted,
    skipped: rpSkipped,
  });

  // 5. UserPermissions
  let upUpserted = 0;
  let upSkipped = 0;
  for (const row of userPermsRes.rows) {
    const userId = asUuid(row.user_id);
    const moduleKey = asClippedString(row.module_name ?? row.module_key ?? row.module, "", 100);
    if (!userId || !moduleKey || !ctx.userIds.has(userId)) {
      upSkipped += 1;
      if (userId && !ctx.userIds.has(userId)) {
        addWarning(ctx, `user_permissions orphan user_id ${userId} (module=${moduleKey}) skipped`);
      }
      continue;
    }
    const isEnabled = asBoolean(row.is_enabled, true);
    if (!ctx.options.dryRun) {
      await ctx.prisma.userPermission.upsert({
        where: { userId_moduleKey: { userId, moduleKey } },
        update: { isEnabled },
        create: {
          ...(asUuid(row.id) ? { id: asUuid(row.id) as string } : {}),
          userId,
          moduleKey,
          isEnabled,
        },
      });
    }
    upUpserted += 1;
  }
  recordStat(ctx, {
    table: "user_permissions",
    sourceRows: userPermsRes.rows.length,
    upserted: upUpserted,
    skipped: upSkipped,
  });
}
