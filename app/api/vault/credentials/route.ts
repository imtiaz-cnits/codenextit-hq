import { NextRequest, NextResponse } from "next/server";
import { Prisma, SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { encryptPassword } from "@/lib/crypto-server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import {
  canAccessCredential,
  canAccessFolder,
  getAccessibleVaultFolderContext,
  mergePermission,
  normalizeCustomFields,
  type VaultPermission,
} from "@/lib/vault/access";

function parseShareLevel(raw: unknown): SharePermissionLevel {
  return String(raw ?? "").toUpperCase() === "EDIT"
    ? SharePermissionLevel.EDIT
    : SharePermissionLevel.VIEW;
}

const legacyCustomFieldSchema = z.object({
  label: z.string().trim().min(1).max(120),
  value: z.string().max(4000),
  isSecret: z.boolean().optional(),
});

const legacyShareEntrySchema = z.object({
  staff_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  permission_level: z.string().optional(),
  permissionLevel: z.string().optional(),
});

const postBodySchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(191),
  category: z.string().trim().max(80).optional(),
  folder_id: z.string().uuid().optional().nullable(),
  folderId: z.string().uuid().optional().nullable(),
  client_id: z.string().uuid().optional().nullable(),
  url: z.string().trim().max(512).optional().nullable(),
  username: z.string().trim().max(191).optional().nullable(),
  password: z.string().min(1, "Password is required").max(4000),
  notes: z.string().max(10000).optional().nullable(),
  custom_fields: z.array(legacyCustomFieldSchema).optional(),
  customFields: z.array(legacyCustomFieldSchema).optional(),
  attachment_file_id: z.string().uuid().optional().nullable(),
  attachmentFileId: z.string().uuid().optional().nullable(),
  shared_staff: z.array(legacyShareEntrySchema).optional(),
  sharedStaff: z.array(legacyShareEntrySchema).optional(),
});

const putBodySchema = z.object({
  id: z.string().uuid("Valid credential ID is required"),
  title: z.string().trim().min(1).max(191).optional(),
  category: z.string().trim().max(80).optional(),
  folder_id: z.string().uuid().optional().nullable(),
  folderId: z.string().uuid().optional().nullable(),
  client_id: z.string().uuid().optional().nullable(),
  url: z.string().trim().max(512).optional().nullable(),
  username: z.string().trim().max(191).optional().nullable(),
  password: z.string().max(4000).optional().nullable(),
  notes: z.string().max(10000).optional().nullable(),
  custom_fields: z.array(legacyCustomFieldSchema).optional(),
  customFields: z.array(legacyCustomFieldSchema).optional(),
  attachment_file_id: z.string().uuid().optional().nullable(),
  attachmentFileId: z.string().uuid().optional().nullable(),
  shared_staff: z.array(legacyShareEntrySchema).optional(),
  sharedStaff: z.array(legacyShareEntrySchema).optional(),
});

function extractIp(req: NextRequest): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim().slice(0, 64) ?? null;
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) ?? null;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);

    const [folderContext, allCredentials] = await Promise.all([
      getAccessibleVaultFolderContext(auth.userId, auth.access.isAdmin),
      prisma.vaultCredential.findMany({
        include: {
          attachmentFile: { select: { id: true, originalName: true } },
          accessList: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const result = [];
    for (const c of allCredentials) {
      const isCreator = c.createdById === auth.userId;
      const direct = c.accessList.find((a) => a.userId === auth.userId);
      let effective: VaultPermission = isCreator
        ? "EDIT"
        : (direct?.permissionLevel ?? null);

      if (c.folderId !== null) {
        const folderPerm = folderContext.folderPermissions.get(c.folderId) ?? null;
        effective = mergePermission(effective, folderPerm);
      }

      if (effective === null) continue;

      result.push({
        id: c.id,
        title: c.title,
        category: c.category,
        folder_id: c.folderId,
        client_id: c.folderId, // Backward-compatible alias for unmigrated Notes embeds
        url: c.url,
        username: c.username,
        notes: c.notes,
        custom_fields: normalizeCustomFields(c.customFields),
        created_by: c.createdById,
        created_at: c.createdAt.toISOString(),
        updated_at: c.updatedAt.toISOString(),
        has_password: Boolean(c.encryptedPassword),
        permission_level: effective.toLowerCase(),
        shared_with: c.accessList.map((a) => ({
          staff_id: a.userId,
          full_name: a.user.name,
          permission_level: a.permissionLevel.toLowerCase(),
        })),
        file_url: c.attachmentFileId ? `/api/files/${c.attachmentFileId}` : null,
        file_name: c.attachmentFile?.originalName ?? null,
      });
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/vault/credentials error:", err);
    return NextResponse.json({ error: "Failed to fetch credentials" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = postBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request body" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const folderId = v.folderId ?? v.folder_id ?? v.client_id ?? null;
    if (folderId) {
      const folderPerm = await canAccessFolder(auth.userId, folderId, auth.access.isAdmin);
      if (folderPerm !== "EDIT") {
        return NextResponse.json(
          { error: "Forbidden. You do not have edit access to this folder." },
          { status: 403 }
        );
      }
    }

    const encryptedPassword = encryptPassword(v.password);
    const customFields = v.customFields ?? v.custom_fields ?? [];
    const attachmentFileId = v.attachmentFileId ?? v.attachment_file_id ?? null;
    const rawShares = v.sharedStaff ?? v.shared_staff ?? [];
    const ipAddress = extractIp(req);

    if (attachmentFileId) {
      const file = await prisma.storedFile.findUnique({
        where: { id: attachmentFileId },
        select: { id: true, scope: true, uploadedById: true, entityId: true },
      });
      if (!file || file.scope !== "VAULT_ATTACHMENT") {
        return NextResponse.json({ error: "Invalid vault attachment file" }, { status: 400 });
      }
      if (file.uploadedById !== auth.userId || file.entityId !== null) {
        return NextResponse.json(
          { error: "Forbidden. Attachment file is not owned by you or is already linked." },
          { status: 403 }
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const cred = await tx.vaultCredential.create({
        data: {
          title: v.title,
          category: (v.category || "other").toLowerCase(),
          folderId,
          url: v.url || null,
          username: v.username || null,
          encryptedPassword,
          notes: v.notes || null,
          customFields: customFields as Prisma.InputJsonValue,
          attachmentFileId,
          createdById: auth.userId,
        },
        select: { id: true },
      });

      if (attachmentFileId) {
        await tx.storedFile.update({
          where: { id: attachmentFileId },
          data: { entityId: cred.id },
        });
      }

      const deduped = new Map<string, SharePermissionLevel>();
      for (const s of rawShares) {
        const uid = s.userId ?? s.user_id ?? s.staff_id;
        if (uid && uid !== auth.userId) {
          deduped.set(uid, parseShareLevel(s.permissionLevel ?? s.permission_level));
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

    return NextResponse.json({ id: created.id, success: true }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/vault/credentials error:", err);
    return NextResponse.json({ error: "Failed to create credential" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = putBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request body" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const perm = await canAccessCredential(auth.userId, v.id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return NextResponse.json(
        { error: "Forbidden. You do not have edit access to this credential." },
        { status: 403 }
      );
    }

    const updateData: Prisma.VaultCredentialUncheckedUpdateInput = {};
    if (v.title !== undefined) updateData.title = v.title;
    if (v.category !== undefined) updateData.category = v.category.toLowerCase();
    if (v.url !== undefined) updateData.url = v.url;
    if (v.username !== undefined) updateData.username = v.username;
    if (v.notes !== undefined) updateData.notes = v.notes;

    const nextFolderId =
      v.folderId !== undefined
        ? v.folderId
        : v.folder_id !== undefined
          ? v.folder_id
          : v.client_id;
    if (nextFolderId !== undefined) {
      if (nextFolderId !== null) {
        const targetPerm = await canAccessFolder(auth.userId, nextFolderId, auth.access.isAdmin);
        if (targetPerm !== "EDIT") {
          return NextResponse.json(
            { error: "Forbidden. You do not have edit access to the target folder." },
            { status: 403 }
          );
        }
      }
      updateData.folderId = nextFolderId;
    }

    const nextCustomFields = v.customFields ?? v.custom_fields;
    if (nextCustomFields !== undefined) {
      updateData.customFields = nextCustomFields as Prisma.InputJsonValue;
    }

    const nextAttachment =
      v.attachmentFileId !== undefined ? v.attachmentFileId : v.attachment_file_id;
    if (nextAttachment !== undefined) {
      if (nextAttachment !== null) {
        const file = await prisma.storedFile.findUnique({
          where: { id: nextAttachment },
          select: { id: true, scope: true, uploadedById: true, entityId: true },
        });
        if (!file || file.scope !== "VAULT_ATTACHMENT") {
          return NextResponse.json({ error: "Invalid vault attachment file" }, { status: 400 });
        }
        const alreadyLinkedToSelf = file.entityId === v.id;
        if (
          !alreadyLinkedToSelf &&
          (file.uploadedById !== auth.userId || file.entityId !== null)
        ) {
          return NextResponse.json(
            { error: "Forbidden. Attachment file is not owned by you or is already linked." },
            { status: 403 }
          );
        }
      }
      updateData.attachmentFileId = nextAttachment;
    }

    if (v.password && v.password.length > 0) {
      updateData.encryptedPassword = encryptPassword(v.password);
    }

    const rawShares = v.sharedStaff !== undefined ? v.sharedStaff : v.shared_staff;
    const ipAddress = extractIp(req);

    await prisma.$transaction(async (tx) => {
      await tx.vaultCredential.update({
        where: { id: v.id },
        data: updateData,
      });

      if (nextAttachment) {
        await tx.storedFile.update({
          where: { id: nextAttachment },
          data: { entityId: v.id },
        });
      }

      // Partial-update safety: only modify sharing when explicitly passed
      if (rawShares !== undefined) {
        await tx.vaultCredentialAccess.deleteMany({ where: { credentialId: v.id } });
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of rawShares) {
          const uid = s.userId ?? s.user_id ?? s.staff_id;
          if (uid) {
            deduped.set(uid, parseShareLevel(s.permissionLevel ?? s.permission_level));
          }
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

    return NextResponse.json({ id: v.id, success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PUT /api/vault/credentials error:", err);
    return NextResponse.json({ error: "Failed to update credential" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Credential ID is required" }, { status: 400 });
    }

    const perm = await canAccessCredential(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return NextResponse.json(
        { error: "Forbidden. You do not have permission to delete this credential." },
        { status: 403 }
      );
    }

    const ipAddress = extractIp(req);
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

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("DELETE /api/vault/credentials error:", err);
    return NextResponse.json({ error: "Failed to delete credential" }, { status: 500 });
  }
}
