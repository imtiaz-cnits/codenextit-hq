"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Prisma, SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { decryptPassword, encryptPassword } from "@/lib/crypto-server";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  canAccessCredential,
  canAccessFolder,
  getAccessibleVaultFolderContext,
  mergePermission,
  normalizeCustomFields,
  wouldCreateFolderCycle,
  type VaultCustomField,
  type VaultPermission,
} from "@/lib/vault/access";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

// ---------------------------------------------------------------------------
// Serialized DTOs (NEVER include encryptedPassword or plaintext passwords)
// ---------------------------------------------------------------------------

export interface VaultShareEntryDto {
  userId: string;
  userName: string;
  userEmail: string;
  permissionLevel: SharePermissionLevel;
}

export interface VaultFolderDto {
  id: string;
  name: string;
  parentId: string | null;
  clientId: string | null;
  clientName: string | null;
  isSystem: boolean;
  createdById: string | null;
  permissionLevel: VaultPermission; // null means navigation-only ancestor
  credentialCount: number;
  sharedWith: VaultShareEntryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface VaultCredentialDto {
  id: string;
  folderId: string | null;
  folderName: string | null;
  title: string;
  category: string;
  url: string | null;
  username: string | null;
  hasPassword: boolean;
  notes: string | null;
  customFields: VaultCustomField[];
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  attachmentMimeType: string | null;
  createdById: string | null;
  createdByName: string | null;
  permissionLevel: SharePermissionLevel;
  sharedWith: VaultShareEntryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface VaultAuditLogDto {
  id: string;
  credentialId: string | null;
  credentialTitle: string;
  folderName: string;
  userId: string | null;
  userName: string;
  action: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface VaultStaffOption {
  id: string;
  name: string;
  email: string;
}

export interface VaultClientOption {
  id: string;
  companyName: string;
}

export interface VaultWorkspaceData {
  folders: VaultFolderDto[];
  credentials: VaultCredentialDto[];
  staffOptions: VaultStaffOption[];
  clientOptions: VaultClientOption[];
  auditLogs: VaultAuditLogDto[];
  currentUserId: string;
  isAdmin: boolean;
}

// ---------------------------------------------------------------------------
// Validation Schemas
// ---------------------------------------------------------------------------

const customFieldSchema = z.object({
  label: z.string().trim().min(1, "Field label is required").max(120),
  value: z.string().max(4000),
  isSecret: z.boolean().optional(),
});

const shareItemSchema = z.object({
  userId: z.string().uuid("Invalid staff user ID"),
  permissionLevel: z.nativeEnum(SharePermissionLevel).default(SharePermissionLevel.VIEW),
});

const createFolderSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required").max(191),
  parentId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
});

const updateFolderSchema = z.object({
  id: z.string().uuid("Invalid folder ID"),
  name: z.string().trim().min(1, "Folder name is required").max(191),
  parentId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
});

const folderSharingSchema = z.object({
  folderId: z.string().uuid("Invalid folder ID"),
  shares: z.array(shareItemSchema),
});

const createCredentialSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(191),
  category: z.string().trim().min(1).max(80).default("other"),
  folderId: z.string().uuid().optional().nullable(),
  url: z.string().trim().max(512).optional().nullable(),
  username: z.string().trim().max(191).optional().nullable(),
  password: z.string().min(1, "Password is required").max(4000),
  notes: z.string().max(10000).optional().nullable(),
  customFields: z.array(customFieldSchema).optional().default([]),
  attachmentFileId: z.string().uuid().optional().nullable(),
  sharedStaff: z.array(shareItemSchema).optional(),
});

const updateCredentialSchema = z.object({
  id: z.string().uuid("Invalid credential ID"),
  title: z.string().trim().min(1, "Title is required").max(191),
  category: z.string().trim().min(1).max(80).default("other"),
  folderId: z.string().uuid().optional().nullable(),
  url: z.string().trim().max(512).optional().nullable(),
  username: z.string().trim().max(191).optional().nullable(),
  password: z.string().max(4000).optional().nullable(), // Empty/undefined keeps existing ciphertext
  notes: z.string().max(10000).optional().nullable(),
  customFields: z.array(customFieldSchema).optional(),
  attachmentFileId: z.string().uuid().optional().nullable(),
  sharedStaff: z.array(shareItemSchema).optional(), // Undefined preserves existing shares
});

const credentialSharingSchema = z.object({
  credentialId: z.string().uuid("Invalid credential ID"),
  shares: z.array(shareItemSchema),
});

const decryptSchema = z.object({
  credentialId: z.string().uuid("Invalid credential ID"),
  action: z.enum(["view", "copy"]).default("view"),
});

async function extractRequestIp(): Promise<string | null> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = h.get("x-real-ip")?.trim();
    return realIp ? realIp.slice(0, 64) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Workspace Query
// ---------------------------------------------------------------------------

export async function getVaultWorkspace(): Promise<ActionResult<VaultWorkspaceData>> {
  try {
    const auth = await requireModule("vault");

    const [
      folderContext,
      allFoldersRaw,
      allCredentialsRaw,
      staffOptions,
      clientOptions,
      auditLogsRaw,
    ] = await Promise.all([
      getAccessibleVaultFolderContext(auth.userId, auth.access.isAdmin),
      prisma.vaultFolder.findMany({
        include: {
          client: { select: { companyName: true } },
          accessList: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      }),
      prisma.vaultCredential.findMany({
        include: {
          folder: { select: { id: true, name: true } },
          attachmentFile: { select: { id: true, originalName: true, mimeType: true } },
          createdBy: { select: { id: true, name: true } },
          accessList: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.findMany({
        where: { isActive: true, clientId: null },
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
      prisma.client.findMany({
        select: { id: true, companyName: true },
        orderBy: { companyName: "asc" },
      }),
      auth.access.isAdmin
        ? prisma.vaultAuditLog.findMany({
            include: {
              user: { select: { name: true } },
              credential: {
                select: {
                  title: true,
                  folder: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 150,
          })
        : Promise.resolve([]),
    ]);

    const visibleCredentials: VaultCredentialDto[] = [];
    const folderCredentialCount = new Map<string, number>();

    for (const c of allCredentialsRaw) {
      const isCreator = c.createdById === auth.userId;
      const directShare = c.accessList.find((a) => a.userId === auth.userId);
      let effective: VaultPermission = isCreator
        ? "EDIT"
        : (directShare?.permissionLevel ?? null);

      if (c.folderId !== null) {
        const folderPerm = folderContext.folderPermissions.get(c.folderId) ?? null;
        effective = mergePermission(effective, folderPerm);
      }

      if (effective === null) continue;

      if (c.folderId) {
        folderCredentialCount.set(c.folderId, (folderCredentialCount.get(c.folderId) ?? 0) + 1);
      }

      visibleCredentials.push({
        id: c.id,
        folderId: c.folderId,
        folderName: c.folder?.name ?? null,
        title: c.title,
        category: c.category,
        url: c.url,
        username: c.username,
        hasPassword: Boolean(c.encryptedPassword && c.encryptedPassword.length > 0),
        notes: c.notes,
        customFields: normalizeCustomFields(c.customFields),
        attachmentFileId: c.attachmentFileId,
        attachmentFileName: c.attachmentFile?.originalName ?? null,
        attachmentMimeType: c.attachmentFile?.mimeType ?? null,
        createdById: c.createdById,
        createdByName: c.createdBy?.name ?? null,
        permissionLevel: effective,
        sharedWith: c.accessList.map((a) => ({
          userId: a.userId,
          userName: a.user.name,
          userEmail: a.user.email,
          permissionLevel: a.permissionLevel,
        })),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      });
    }

    const visibleFolders: VaultFolderDto[] = allFoldersRaw
      .filter((f) => folderContext.navigationFolderIds.has(f.id))
      .map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        clientId: f.clientId,
        clientName: f.client?.companyName ?? null,
        isSystem: f.isSystem,
        createdById: f.createdById,
        permissionLevel: folderContext.folderPermissions.get(f.id) ?? null,
        credentialCount: folderCredentialCount.get(f.id) ?? 0,
        sharedWith: f.accessList.map((a) => ({
          userId: a.userId,
          userName: a.user.name,
          userEmail: a.user.email,
          permissionLevel: a.permissionLevel,
        })),
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      }));

    const auditLogs: VaultAuditLogDto[] = auditLogsRaw.map((log) => ({
      id: log.id,
      credentialId: log.credentialId,
      credentialTitle: log.credential?.title ?? "Deleted Credential",
      folderName: log.credential?.folder?.name ?? "Personal / Unfiled",
      userId: log.userId,
      userName: log.user?.name ?? "System / Unknown",
      action: log.action,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt.toISOString(),
    }));

    return ok({
      folders: visibleFolders,
      credentials: visibleCredentials,
      staffOptions,
      clientOptions,
      auditLogs,
      currentUserId: auth.userId,
      isAdmin: auth.access.isAdmin,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load password vault");
  }
}

// ---------------------------------------------------------------------------
// Folder Mutations
// ---------------------------------------------------------------------------

export async function createVaultFolder(
  rawInput: z.input<typeof createFolderSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = createFolderSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    if (v.parentId) {
      const parentPerm = await canAccessFolder(auth.userId, v.parentId, auth.access.isAdmin);
      if (parentPerm !== "EDIT") {
        return fail("You do not have edit permission on the selected parent folder.");
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const folder = await tx.vaultFolder.create({
        data: {
          name: v.name,
          parentId: v.parentId || null,
          clientId: v.clientId || null,
          createdById: auth.userId,
        },
        select: { id: true },
      });

      await tx.vaultFolderAccess.create({
        data: {
          folderId: folder.id,
          userId: auth.userId,
          permissionLevel: SharePermissionLevel.EDIT,
        },
      });

      return folder;
    });

    revalidatePath("/vault");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create vault folder");
  }
}

export async function updateVaultFolder(
  rawInput: z.input<typeof updateFolderSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = updateFolderSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const [folder, perm, isCycle] = await Promise.all([
      prisma.vaultFolder.findUnique({
        where: { id: v.id },
        select: { id: true, isSystem: true, name: true },
      }),
      canAccessFolder(auth.userId, v.id, auth.access.isAdmin),
      wouldCreateFolderCycle(v.id, v.parentId ?? null),
    ]);

    if (!folder) return fail("Folder not found.");
    if (folder.isSystem) return fail("System folders cannot be renamed or moved.");
    if (perm !== "EDIT") return fail("You do not have edit permission on this folder.");
    if (isCycle) return fail("Cannot move a folder into itself or one of its subfolders.");

    if (v.parentId) {
      const parentPerm = await canAccessFolder(auth.userId, v.parentId, auth.access.isAdmin);
      if (parentPerm !== "EDIT") {
        return fail("You do not have edit permission on the target parent folder.");
      }
    }

    // Never touches VaultFolderAccess
    await prisma.vaultFolder.update({
      where: { id: v.id },
      data: {
        name: v.name,
        parentId: v.parentId ?? null,
        clientId: v.clientId ?? null,
      },
    });

    revalidatePath("/vault");
    return ok({ id: v.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update vault folder");
  }
}

export async function deleteVaultFolder(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    if (!id) return fail("Folder ID is required.");

    const [folder, perm, childCount, credCount] = await Promise.all([
      prisma.vaultFolder.findUnique({
        where: { id },
        select: { id: true, isSystem: true, createdById: true },
      }),
      canAccessFolder(auth.userId, id, auth.access.isAdmin),
      prisma.vaultFolder.count({ where: { parentId: id } }),
      prisma.vaultCredential.count({ where: { folderId: id } }),
    ]);

    if (!folder) return fail("Folder not found.");
    if (folder.isSystem) return fail("System folders cannot be deleted.");
    if (!auth.access.isAdmin && folder.createdById !== auth.userId && perm !== "EDIT") {
      return fail("You do not have permission to delete this folder.");
    }
    if (childCount > 0 || credCount > 0) {
      return fail(
        "Folder is not empty. Move or delete its subfolders and credentials first."
      );
    }

    await prisma.vaultFolder.delete({ where: { id } });
    revalidatePath("/vault");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete vault folder");
  }
}

export async function updateVaultFolderSharing(
  rawInput: z.input<typeof folderSharingSchema>
): Promise<ActionResult<{ folderId: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = folderSharingSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const folder = await prisma.vaultFolder.findUnique({
      where: { id: v.folderId },
      select: { id: true, createdById: true },
    });
    if (!folder) return fail("Folder not found.");
    if (!auth.access.isAdmin && folder.createdById !== auth.userId) {
      return fail("Only the folder owner or an admin can change folder sharing.");
    }

    const deduped = new Map<string, SharePermissionLevel>();
    for (const share of v.shares) {
      deduped.set(share.userId, share.permissionLevel);
    }

    await prisma.$transaction(async (tx) => {
      await tx.vaultFolderAccess.deleteMany({ where: { folderId: v.folderId } });
      if (deduped.size > 0) {
        await tx.vaultFolderAccess.createMany({
          data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
            folderId: v.folderId,
            userId,
            permissionLevel,
          })),
        });
      }
    });

    revalidatePath("/vault");
    return ok({ folderId: v.folderId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update folder sharing");
  }
}

// ---------------------------------------------------------------------------
// Credential Mutations & On-Demand Decryption
// ---------------------------------------------------------------------------

export async function createVaultCredential(
  rawInput: z.input<typeof createCredentialSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = createCredentialSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    if (v.folderId) {
      const perm = await canAccessFolder(auth.userId, v.folderId, auth.access.isAdmin);
      if (perm !== "EDIT") {
        return fail("You do not have edit access to the selected folder.");
      }
    }

    if (v.attachmentFileId) {
      const file = await prisma.storedFile.findUnique({
        where: { id: v.attachmentFileId },
        select: { id: true, scope: true, uploadedById: true, entityId: true },
      });
      if (!file || file.scope !== "VAULT_ATTACHMENT") {
        return fail("Invalid vault attachment file.");
      }
      if (file.uploadedById !== auth.userId || file.entityId !== null) {
        return fail("Forbidden. Attachment file is not owned by you or is already linked.");
      }
    }

    const encryptedPassword = encryptPassword(v.password);
    const ipAddress = await extractRequestIp();

    const created = await prisma.$transaction(async (tx) => {
      const cred = await tx.vaultCredential.create({
        data: {
          title: v.title,
          category: v.category.toLowerCase(),
          folderId: v.folderId || null,
          url: v.url || null,
          username: v.username || null,
          encryptedPassword,
          notes: v.notes || null,
          customFields: v.customFields as Prisma.InputJsonValue,
          attachmentFileId: v.attachmentFileId || null,
          createdById: auth.userId,
        },
        select: { id: true },
      });

      if (v.sharedStaff && v.sharedStaff.length > 0) {
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of v.sharedStaff) {
          if (s.userId !== auth.userId) {
            deduped.set(s.userId, s.permissionLevel);
          }
        }
        if (deduped.size > 0) {
          await tx.vaultCredentialAccess.createMany({
            data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
              credentialId: cred.id,
              userId,
              permissionLevel,
            })),
          });
        }
      }

      if (v.attachmentFileId) {
        await tx.storedFile.update({
          where: { id: v.attachmentFileId },
          data: { entityId: cred.id },
        });
      }

      await tx.vaultAuditLog.create({
        data: {
          credentialId: cred.id,
          userId: auth.userId,
          action: "CREATED",
          ipAddress,
        },
      });

      return cred;
    });

    revalidatePath("/vault");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create credential");
  }
}

export async function updateVaultCredential(
  rawInput: z.input<typeof updateCredentialSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = updateCredentialSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const perm = await canAccessCredential(auth.userId, v.id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return fail("You do not have edit permission on this credential.");
    }

    if (v.folderId) {
      const targetFolderPerm = await canAccessFolder(auth.userId, v.folderId, auth.access.isAdmin);
      if (targetFolderPerm !== "EDIT") {
        return fail("You do not have edit permission on the destination folder.");
      }
    }

    if (v.attachmentFileId) {
      const file = await prisma.storedFile.findUnique({
        where: { id: v.attachmentFileId },
        select: { id: true, scope: true, uploadedById: true, entityId: true },
      });
      if (!file || file.scope !== "VAULT_ATTACHMENT") {
        return fail("Invalid vault attachment file.");
      }
      const alreadyLinkedToSelf = file.entityId === v.id;
      if (
        !alreadyLinkedToSelf &&
        (file.uploadedById !== auth.userId || file.entityId !== null)
      ) {
        return fail("Forbidden. Attachment file is not owned by you or is already linked.");
      }
    }

    const updateData: Prisma.VaultCredentialUncheckedUpdateInput = {
      title: v.title,
      category: v.category.toLowerCase(),
      folderId: v.folderId ?? null,
      url: v.url ?? null,
      username: v.username ?? null,
      notes: v.notes ?? null,
    };

    if (v.customFields !== undefined) {
      updateData.customFields = v.customFields as Prisma.InputJsonValue;
    }

    if (v.attachmentFileId !== undefined) {
      updateData.attachmentFileId = v.attachmentFileId;
    }

    // Only re-encrypt if a non-empty replacement password was explicitly supplied
    if (v.password && v.password.length > 0) {
      updateData.encryptedPassword = encryptPassword(v.password);
    }

    const ipAddress = await extractRequestIp();

    await prisma.$transaction(async (tx) => {
      await tx.vaultCredential.update({
        where: { id: v.id },
        data: updateData,
      });

      if (v.attachmentFileId) {
        await tx.storedFile.update({
          where: { id: v.attachmentFileId },
          data: { entityId: v.id },
        });
      }

      // Partial-update safety: ONLY replace access rows when sharedStaff is explicitly provided
      if (v.sharedStaff !== undefined) {
        await tx.vaultCredentialAccess.deleteMany({ where: { credentialId: v.id } });
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of v.sharedStaff) {
          deduped.set(s.userId, s.permissionLevel);
        }
        if (deduped.size > 0) {
          await tx.vaultCredentialAccess.createMany({
            data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
              credentialId: v.id,
              userId,
              permissionLevel,
            })),
          });
        }
      }

      await tx.vaultAuditLog.create({
        data: {
          credentialId: v.id,
          userId: auth.userId,
          action: "UPDATED",
          ipAddress,
        },
      });
    });

    revalidatePath("/vault");
    return ok({ id: v.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update credential");
  }
}

export async function updateVaultCredentialSharing(
  rawInput: z.input<typeof credentialSharingSchema>
): Promise<ActionResult<{ credentialId: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = credentialSharingSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const perm = await canAccessCredential(auth.userId, v.credentialId, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return fail("You do not have edit permission to change sharing on this credential.");
    }

    const deduped = new Map<string, SharePermissionLevel>();
    for (const s of v.shares) {
      deduped.set(s.userId, s.permissionLevel);
    }

    await prisma.$transaction(async (tx) => {
      await tx.vaultCredentialAccess.deleteMany({
        where: { credentialId: v.credentialId },
      });
      if (deduped.size > 0) {
        await tx.vaultCredentialAccess.createMany({
          data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
            credentialId: v.credentialId,
            userId,
            permissionLevel,
          })),
        });
      }
    });

    revalidatePath("/vault");
    return ok({ credentialId: v.credentialId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update credential sharing");
  }
}

export async function deleteVaultCredential(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    if (!id) return fail("Credential ID is required.");

    const perm = await canAccessCredential(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return fail("You do not have permission to delete this credential.");
    }

    const ipAddress = await extractRequestIp();

    await prisma.$transaction(async (tx) => {
      await tx.vaultAuditLog.create({
        data: {
          credentialId: id,
          userId: auth.userId,
          action: "DELETED",
          ipAddress,
        },
      });
      await tx.vaultCredential.delete({ where: { id } });
    });

    revalidatePath("/vault");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete credential");
  }
}

export async function attachVaultFile(
  credentialId: string,
  fileId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const perm = await canAccessCredential(auth.userId, credentialId, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden.");

    const file = await prisma.storedFile.findUnique({
      where: { id: fileId },
      select: { id: true, scope: true, uploadedById: true, entityId: true },
    });
    if (!file || file.scope !== "VAULT_ATTACHMENT") {
      return fail("Invalid vault attachment file.");
    }
    const alreadyLinkedToSelf = file.entityId === credentialId;
    if (
      !alreadyLinkedToSelf &&
      (file.uploadedById !== auth.userId || file.entityId !== null)
    ) {
      return fail("Forbidden. Attachment file is not owned by you or is already linked.");
    }

    await prisma.$transaction([
      prisma.vaultCredential.update({
        where: { id: credentialId },
        data: { attachmentFileId: fileId },
      }),
      prisma.storedFile.update({
        where: { id: fileId },
        data: { entityId: credentialId },
      }),
    ]);

    revalidatePath("/vault");
    return ok({ id: credentialId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to attach file to credential");
  }
}

export async function removeVaultFile(
  credentialId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("vault");
    const perm = await canAccessCredential(auth.userId, credentialId, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden.");

    await prisma.vaultCredential.update({
      where: { id: credentialId },
      data: { attachmentFileId: null },
    });

    revalidatePath("/vault");
    return ok({ id: credentialId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to remove credential attachment");
  }
}

export async function decryptVaultCredential(
  rawInput: z.input<typeof decryptSchema>
): Promise<ActionResult<{ password: string }>> {
  try {
    const auth = await requireModule("vault");
    const parsed = decryptSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { credentialId, action } = parsed.data;
    const perm = await canAccessCredential(auth.userId, credentialId, auth.access.isAdmin);
    if (perm === null) {
      return fail("Forbidden. You do not have access to this credential.");
    }

    const cred = await prisma.vaultCredential.findUnique({
      where: { id: credentialId },
      select: { id: true, encryptedPassword: true },
    });
    if (!cred) return fail("Credential not found.");

    const password = decryptPassword(cred.encryptedPassword);
    const ipAddress = await extractRequestIp();

    await prisma.vaultAuditLog.create({
      data: {
        credentialId: cred.id,
        userId: auth.userId,
        action: action === "copy" ? "COPIED" : "VIEWED",
        ipAddress,
      },
    });

    return ok({ password });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to decrypt credential password");
  }
}
