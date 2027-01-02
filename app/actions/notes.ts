"use server";

import { revalidatePath } from "next/cache";
import { SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import { sanitizeNoteHtml } from "@/lib/sanitize-html";
import {
  canAccessNote,
  canAccessNoteFolder,
  getAccessibleNoteFolderContext,
  mergeNotePermission,
  wouldCreateNoteFolderCycle,
  type NotePermission,
} from "@/lib/notes/access";
import {
  getAccessibleVaultFolderContext,
  mergePermission as mergeVaultPermission,
  type VaultPermission,
} from "@/lib/vault/access";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

export interface NoteShareEntryDto {
  userId: string;
  userName: string;
  userEmail: string;
  permissionLevel: SharePermissionLevel;
}

export interface NoteFolderDto {
  id: string;
  name: string;
  parentId: string | null;
  clientId: string | null;
  clientName: string | null;
  createdById: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  permissionLevel: NotePermission;
  noteCount: number;
  sharedWith: NoteShareEntryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteDto {
  id: string;
  title: string;
  content: string;
  folderId: string | null;
  folderName: string | null;
  clientId: string | null;
  clientName: string | null;
  audioFileId: string | null;
  audioUrl: string | null;
  createdById: string | null;
  createdByName: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  permissionLevel: SharePermissionLevel;
  sharedWith: NoteShareEntryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteVaultEmbedOption {
  id: string;
  title: string;
  category: string;
  username: string | null;
  url: string | null;
  folderName: string | null;
}

export interface NotesWorkspaceData {
  folders: NoteFolderDto[];
  notes: NoteDto[];
  staffOptions: Array<{ id: string; name: string; email: string }>;
  clientOptions: Array<{ id: string; companyName: string }>;
  vaultOptions: NoteVaultEmbedOption[];
  currentUserId: string;
  isAdmin: boolean;
}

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

const createNoteSchema = z.object({
  title: z.string().trim().min(1, "Note title is required").max(255),
  content: z.string().max(500000).optional().default(""),
  folderId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  audioFileId: z.string().uuid().optional().nullable(),
  audioUrl: z.string().max(1000).optional().nullable(),
  sharedStaff: z.array(shareItemSchema).optional(),
});

const updateNoteSchema = z.object({
  id: z.string().uuid("Invalid note ID"),
  title: z.string().trim().min(1, "Note title is required").max(255).optional(),
  content: z.string().max(500000).optional(),
  folderId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  audioFileId: z.string().uuid().optional().nullable(),
  audioUrl: z.string().max(1000).optional().nullable(),
  sharedStaff: z.array(shareItemSchema).optional(), // Undefined preserves existing NoteAccess
});

const noteSharingSchema = z.object({
  noteId: z.string().uuid("Invalid note ID"),
  shares: z.array(shareItemSchema),
});

export async function getNotesWorkspace(): Promise<ActionResult<NotesWorkspaceData>> {
  try {
    const auth = await requireModule("notes");
    const canSeeVault =
      auth.access.isSuperAdmin || auth.access.permissions.includes("vault");

    const [
      folderContext,
      allFoldersRaw,
      allNotesRaw,
      staffOptions,
      clientOptions,
      vaultContext,
      allVaultCredsRaw,
    ] = await Promise.all([
      getAccessibleNoteFolderContext(auth.userId, auth.access.isAdmin),
      prisma.noteFolder.findMany({
        include: {
          client: { select: { companyName: true } },
          accessList: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
        orderBy: [{ isPinned: "desc" }, { name: "asc" }],
      }),
      prisma.note.findMany({
        include: {
          folder: { select: { id: true, name: true } },
          client: { select: { id: true, companyName: true } },
          createdBy: { select: { id: true, name: true } },
          accessList: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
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
      canSeeVault
        ? getAccessibleVaultFolderContext(auth.userId, auth.access.isAdmin)
        : Promise.resolve(null),
      canSeeVault
        ? prisma.vaultCredential.findMany({
            select: {
              id: true,
              title: true,
              category: true,
              username: true,
              url: true,
              folderId: true,
              createdById: true,
              folder: { select: { name: true } },
              accessList: {
                where: { userId: auth.userId },
                select: { permissionLevel: true },
              },
            },
            orderBy: { title: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const visibleNotes: NoteDto[] = [];
    const folderNoteCounts = new Map<string, number>();

    for (const n of allNotesRaw) {
      const isCreator = n.createdById === auth.userId;
      const direct = n.accessList.find((a) => a.userId === auth.userId);
      let effective: NotePermission =
        auth.access.isAdmin || isCreator ? "EDIT" : (direct?.permissionLevel ?? null);

      if (n.folderId !== null) {
        const folderPerm = folderContext.folderPermissions.get(n.folderId) ?? null;
        effective = mergeNotePermission(effective, folderPerm);
      }

      if (effective === null) continue;

      if (n.folderId) {
        folderNoteCounts.set(n.folderId, (folderNoteCounts.get(n.folderId) ?? 0) + 1);
      }

      visibleNotes.push({
        id: n.id,
        title: n.title,
        content: sanitizeNoteHtml(n.content),
        folderId: n.folderId,
        folderName: n.folder?.name ?? null,
        clientId: n.clientId,
        clientName: n.client?.companyName ?? null,
        audioFileId: n.audioFileId,
        audioUrl: n.audioFileId ? `/api/files/${n.audioFileId}` : n.audioUrl,
        createdById: n.createdById,
        createdByName: n.createdBy?.name ?? null,
        isPinned: n.isPinned,
        isFavorite: n.isFavorite,
        permissionLevel: effective,
        sharedWith: n.accessList.map((a) => ({
          userId: a.userId,
          userName: a.user.name,
          userEmail: a.user.email,
          permissionLevel: a.permissionLevel,
        })),
        createdAt: n.createdAt.toISOString(),
        updatedAt: n.updatedAt.toISOString(),
      });
    }

    const visibleFolders: NoteFolderDto[] = allFoldersRaw
      .filter((f) => folderContext.navigationFolderIds.has(f.id))
      .map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        clientId: f.clientId,
        clientName: f.client?.companyName ?? null,
        createdById: f.createdById,
        isPinned: f.isPinned,
        isFavorite: f.isFavorite,
        permissionLevel: folderContext.folderPermissions.get(f.id) ?? null,
        noteCount: folderNoteCounts.get(f.id) ?? 0,
        sharedWith: f.accessList.map((a) => ({
          userId: a.userId,
          userName: a.user.name,
          userEmail: a.user.email,
          permissionLevel: a.permissionLevel,
        })),
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      }));

    const vaultOptions: NoteVaultEmbedOption[] = [];
    if (canSeeVault && vaultContext) {
      for (const vc of allVaultCredsRaw) {
        let perm: VaultPermission =
          vc.createdById === auth.userId
            ? "EDIT"
            : (vc.accessList[0]?.permissionLevel ?? null);
        if (vc.folderId !== null) {
          perm = mergeVaultPermission(
            perm,
            vaultContext.folderPermissions.get(vc.folderId) ?? null
          );
        }
        if (perm === null) continue;
        vaultOptions.push({
          id: vc.id,
          title: vc.title,
          category: vc.category,
          username: vc.username,
          url: vc.url,
          folderName: vc.folder?.name ?? null,
        });
      }
    }

    return ok({
      folders: visibleFolders,
      notes: visibleNotes,
      staffOptions,
      clientOptions,
      vaultOptions,
      currentUserId: auth.userId,
      isAdmin: auth.access.isAdmin,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load notes workspace");
  }
}

export async function createNoteFolder(
  rawInput: z.input<typeof createFolderSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = createFolderSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    if (v.parentId) {
      const parentPerm = await canAccessNoteFolder(
        auth.userId,
        v.parentId,
        auth.access.isAdmin
      );
      if (parentPerm !== "EDIT") {
        return fail("You do not have edit access to the selected parent folder.");
      }
    }

    const created = await prisma.noteFolder.create({
      data: {
        name: v.name,
        parentId: v.parentId || null,
        clientId: v.clientId || null,
        createdById: auth.userId,
      },
      select: { id: true },
    });

    revalidatePath("/notes");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create folder");
  }
}

function isSafeAudioUrl(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/api/files/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function updateNoteFolder(
  rawInput: z.input<typeof updateFolderSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = updateFolderSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const [perm, isCycle, targetParentPerm] = await Promise.all([
      canAccessNoteFolder(auth.userId, v.id, auth.access.isAdmin),
      wouldCreateNoteFolderCycle(v.id, v.parentId ?? null),
      v.parentId
        ? canAccessNoteFolder(auth.userId, v.parentId, auth.access.isAdmin)
        : Promise.resolve("EDIT" as const),
    ]);

    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");
    if (v.parentId && targetParentPerm !== "EDIT") {
      return fail("You do not have edit access to the target parent folder.");
    }
    if (isCycle) return fail("Cannot move a folder into itself or a subfolder.");

    await prisma.noteFolder.update({
      where: { id: v.id },
      data: {
        name: v.name,
        parentId: v.parentId ?? null,
        clientId: v.clientId ?? null,
      },
    });

    revalidatePath("/notes");
    return ok({ id: v.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update folder");
  }
}

export async function deleteNoteFolder(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    if (!id) return fail("Folder ID is required");

    const [perm, childCount, noteCount] = await Promise.all([
      canAccessNoteFolder(auth.userId, id, auth.access.isAdmin),
      prisma.noteFolder.count({ where: { parentId: id } }),
      prisma.note.count({ where: { folderId: id } }),
    ]);

    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");
    if (childCount > 0 || noteCount > 0) {
      return fail("Folder is not empty. Move or delete its notes and subfolders first.");
    }

    await prisma.noteFolder.delete({ where: { id } });
    revalidatePath("/notes");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete folder");
  }
}

export async function updateNoteFolderSharing(
  rawInput: z.input<typeof folderSharingSchema>
): Promise<ActionResult<{ folderId: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = folderSharingSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const perm = await canAccessNoteFolder(auth.userId, v.folderId, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");

    const deduped = new Map<string, SharePermissionLevel>();
    for (const s of v.shares) {
      deduped.set(s.userId, s.permissionLevel);
    }

    await prisma.$transaction(async (tx) => {
      await tx.noteFolderAccess.deleteMany({ where: { folderId: v.folderId } });
      if (deduped.size > 0) {
        await tx.noteFolderAccess.createMany({
          data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
            folderId: v.folderId,
            userId,
            permissionLevel,
          })),
        });
      }
    });

    revalidatePath("/notes");
    return ok({ folderId: v.folderId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update folder sharing");
  }
}

export async function createNote(
  rawInput: z.input<typeof createNoteSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = createNoteSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    if (v.folderId) {
      const folderPerm = await canAccessNoteFolder(
        auth.userId,
        v.folderId,
        auth.access.isAdmin
      );
      if (folderPerm !== "EDIT") {
        return fail("You do not have edit access to the selected folder.");
      }
    }

    if (v.audioUrl && !isSafeAudioUrl(v.audioUrl)) {
      return fail("Invalid audio URL scheme.");
    }
    if (v.audioFileId) {
      const audioFile = await prisma.storedFile.findUnique({
        where: { id: v.audioFileId },
        select: { id: true, scope: true, uploadedById: true, entityId: true },
      });
      if (!audioFile || audioFile.scope !== "NOTE_ASSET") {
        return fail("Invalid note audio file.");
      }
      if (audioFile.uploadedById !== auth.userId || audioFile.entityId !== null) {
        return fail("Forbidden. Audio file is not owned by you or is already linked.");
      }
    }

    const safeContent = sanitizeNoteHtml(v.content);
    const created = await prisma.$transaction(async (tx) => {
      const note = await tx.note.create({
        data: {
          title: v.title,
          content: safeContent,
          folderId: v.folderId || null,
          clientId: v.clientId || null,
          audioFileId: v.audioFileId || null,
          audioUrl: v.audioUrl || null,
          createdById: auth.userId,
        },
        select: { id: true },
      });

      if (v.audioFileId) {
        await tx.storedFile.update({
          where: { id: v.audioFileId },
          data: { entityId: note.id },
        });
      }

      if (v.sharedStaff && v.sharedStaff.length > 0) {
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of v.sharedStaff) {
          if (s.userId !== auth.userId) deduped.set(s.userId, s.permissionLevel);
        }
        if (deduped.size > 0) {
          await tx.noteAccess.createMany({
            data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
              noteId: note.id,
              userId,
              permissionLevel,
            })),
          });
        }
      }

      return note;
    });

    revalidatePath("/notes");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create note");
  }
}

export async function updateNote(
  rawInput: z.input<typeof updateNoteSchema>
): Promise<ActionResult<{ id: string; updatedAt: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = updateNoteSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const perm = await canAccessNote(auth.userId, v.id, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");

    if (v.folderId) {
      const folderPerm = await canAccessNoteFolder(
        auth.userId,
        v.folderId,
        auth.access.isAdmin
      );
      if (folderPerm !== "EDIT") {
        return fail("You do not have edit access to the target folder.");
      }
    }

    if (v.audioUrl && !isSafeAudioUrl(v.audioUrl)) {
      return fail("Invalid audio URL scheme.");
    }
    if (v.audioFileId) {
      const audioFile = await prisma.storedFile.findUnique({
        where: { id: v.audioFileId },
        select: { id: true, scope: true, uploadedById: true, entityId: true },
      });
      if (!audioFile || audioFile.scope !== "NOTE_ASSET") {
        return fail("Invalid note audio file.");
      }
      const alreadyLinkedToSelf = audioFile.entityId === v.id;
      if (
        !alreadyLinkedToSelf &&
        (audioFile.uploadedById !== auth.userId || audioFile.entityId !== null)
      ) {
        return fail("Forbidden. Audio file is not owned by you or is already linked.");
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.note.update({
        where: { id: v.id },
        data: {
          ...(v.title !== undefined ? { title: v.title } : {}),
          ...(v.content !== undefined ? { content: sanitizeNoteHtml(v.content) } : {}),
          ...(v.folderId !== undefined ? { folderId: v.folderId } : {}),
          ...(v.clientId !== undefined ? { clientId: v.clientId } : {}),
          ...(v.audioFileId !== undefined ? { audioFileId: v.audioFileId } : {}),
          ...(v.audioUrl !== undefined ? { audioUrl: v.audioUrl } : {}),
        },
        select: { id: true, updatedAt: true },
      });

      if (v.audioFileId) {
        await tx.storedFile.update({
          where: { id: v.audioFileId },
          data: { entityId: v.id },
        });
      }

      // Partial-update safety: only modify NoteAccess when sharedStaff is explicitly passed
      if (v.sharedStaff !== undefined) {
        await tx.noteAccess.deleteMany({ where: { noteId: v.id } });
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of v.sharedStaff) {
          deduped.set(s.userId, s.permissionLevel);
        }
        if (deduped.size > 0) {
          await tx.noteAccess.createMany({
            data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
              noteId: v.id,
              userId,
              permissionLevel,
            })),
          });
        }
      }

      return row;
    });

    revalidatePath("/notes");
    return ok({ id: updated.id, updatedAt: updated.updatedAt.toISOString() });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update note");
  }
}

export async function toggleNotePin(
  id: string,
  isPinned: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const perm = await canAccessNote(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden.");

    await prisma.note.update({ where: { id }, data: { isPinned } });
    revalidatePath("/notes");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update pin status");
  }
}

export async function toggleNoteFavorite(
  id: string,
  isFavorite: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const perm = await canAccessNote(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden.");

    await prisma.note.update({ where: { id }, data: { isFavorite } });
    revalidatePath("/notes");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update favorite status");
  }
}

export async function updateNoteSharing(
  rawInput: z.input<typeof noteSharingSchema>
): Promise<ActionResult<{ noteId: string }>> {
  try {
    const auth = await requireModule("notes");
    const parsed = noteSharingSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const perm = await canAccessNote(auth.userId, v.noteId, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");

    const deduped = new Map<string, SharePermissionLevel>();
    for (const s of v.shares) {
      deduped.set(s.userId, s.permissionLevel);
    }

    await prisma.$transaction(async (tx) => {
      await tx.noteAccess.deleteMany({ where: { noteId: v.noteId } });
      if (deduped.size > 0) {
        await tx.noteAccess.createMany({
          data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
            noteId: v.noteId,
            userId,
            permissionLevel,
          })),
        });
      }
    });

    revalidatePath("/notes");
    return ok({ noteId: v.noteId });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update note sharing");
  }
}

export async function deleteNote(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("notes");
    const perm = await canAccessNote(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") return fail("Forbidden. Edit permission required.");

    await prisma.note.delete({ where: { id } });
    revalidatePath("/notes");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete note");
  }
}
