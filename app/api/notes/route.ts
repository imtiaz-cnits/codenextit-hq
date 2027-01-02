import { NextRequest, NextResponse } from "next/server";
import { SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import {
  canAccessNote,
  canAccessNoteFolder,
  getAccessibleNoteFolderContext,
  mergeNotePermission,
  type NotePermission,
} from "@/lib/notes/access";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import { sanitizeNoteHtml } from "@/lib/sanitize-html";

const shareEntrySchema = z.object({
  staff_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  permission_level: z.string().optional(),
  permissionLevel: z.string().optional(),
});

const postNoteSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  content: z.string().max(500000).optional().default(""),
  client_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  folder_id: z.string().uuid().optional().nullable(),
  folderId: z.string().uuid().optional().nullable(),
  audio_url: z.string().max(1000).optional().nullable(),
  audioUrl: z.string().max(1000).optional().nullable(),
  shared_staff: z.array(shareEntrySchema).optional(),
  sharedStaff: z.array(shareEntrySchema).optional(),
});

const putNoteSchema = z.object({
  id: z.string().uuid("Valid note ID is required"),
  title: z.string().trim().min(1).max(255).optional(),
  content: z.string().max(500000).optional(),
  client_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  folder_id: z.string().uuid().optional().nullable(),
  folderId: z.string().uuid().optional().nullable(),
  audio_url: z.string().max(1000).optional().nullable(),
  audioUrl: z.string().max(1000).optional().nullable(),
  shared_staff: z.array(shareEntrySchema).optional(),
  sharedStaff: z.array(shareEntrySchema).optional(),
});

function parseLevel(raw: unknown): SharePermissionLevel {
  return String(raw ?? "").toUpperCase() === "EDIT"
    ? SharePermissionLevel.EDIT
    : SharePermissionLevel.VIEW;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);

    const [folderContext, allNotes] = await Promise.all([
      getAccessibleNoteFolderContext(auth.userId, auth.access.isAdmin),
      prisma.note.findMany({
        include: {
          client: { select: { id: true, companyName: true } },
          createdBy: { select: { id: true, name: true } },
          accessList: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      }),
    ]);

    const result = [];
    for (const n of allNotes) {
      const direct = n.accessList.find((a) => a.userId === auth.userId);
      let effective: NotePermission =
        auth.access.isAdmin || n.createdById === auth.userId
          ? "EDIT"
          : (direct?.permissionLevel ?? null);

      if (n.folderId !== null) {
        effective = mergeNotePermission(
          effective,
          folderContext.folderPermissions.get(n.folderId) ?? null
        );
      }

      if (effective === null) continue;

      result.push({
        id: n.id,
        title: n.title,
        content: sanitizeNoteHtml(n.content),
        client_id: n.clientId,
        client_name: n.client?.companyName ?? null,
        folder_id: n.folderId,
        audio_url: n.audioFileId ? `/api/files/${n.audioFileId}` : n.audioUrl,
        is_pinned: n.isPinned,
        is_favorite: n.isFavorite,
        created_by: n.createdById,
        creator_name: n.createdBy?.name ?? "Unknown Staff",
        created_at: n.createdAt.toISOString(),
        updated_at: n.updatedAt.toISOString(),
        permission_level: effective.toLowerCase(),
        shared_with: n.accessList.map((a) => ({
          staff_id: a.userId,
          full_name: a.user.name,
          permission_level: a.permissionLevel.toLowerCase(),
        })),
      });
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/notes error:", err);
    return NextResponse.json({ error: "Failed to load notes" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const body: unknown = await req.json();
    const parsed = postNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const folderId = v.folderId ?? v.folder_id ?? null;
    if (folderId) {
      const folderPerm = await canAccessNoteFolder(
        auth.userId,
        folderId,
        auth.access.isAdmin
      );
      if (folderPerm !== "EDIT") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const safeContent = sanitizeNoteHtml(v.content);
    const rawAudioUrl = v.audioUrl ?? v.audio_url ?? null;
    if (rawAudioUrl && !rawAudioUrl.trim().startsWith("/api/files/")) {
      try {
        const parsedUrl = new URL(rawAudioUrl.trim());
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
          return NextResponse.json({ error: "Invalid audio URL scheme" }, { status: 400 });
        }
      } catch {
        return NextResponse.json({ error: "Invalid audio URL" }, { status: 400 });
      }
    }
    const rawShares = v.sharedStaff ?? v.shared_staff ?? [];

    const created = await prisma.$transaction(async (tx) => {
      const note = await tx.note.create({
        data: {
          title: v.title,
          content: safeContent,
          folderId,
          clientId: v.clientId ?? v.client_id ?? null,
          audioUrl: v.audioUrl ?? v.audio_url ?? null,
          createdById: auth.userId,
        },
        select: { id: true },
      });

      const deduped = new Map<string, SharePermissionLevel>();
      for (const s of rawShares) {
        const uid = s.userId ?? s.user_id ?? s.staff_id;
        if (uid && uid !== auth.userId) {
          deduped.set(uid, parseLevel(s.permissionLevel ?? s.permission_level));
        }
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

      return note;
    });

    return NextResponse.json({ id: created.id, success: true }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/notes error:", err);
    return NextResponse.json({ error: "Failed to create note" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const body: unknown = await req.json();
    const parsed = putNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const perm = await canAccessNote(auth.userId, v.id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const nextFolder = v.folderId !== undefined ? v.folderId : v.folder_id;
    if (nextFolder) {
      const targetFolderPerm = await canAccessNoteFolder(
        auth.userId,
        nextFolder,
        auth.access.isAdmin
      );
      if (targetFolderPerm !== "EDIT") {
        return NextResponse.json(
          { error: "Forbidden. You do not have edit access to the target folder." },
          { status: 403 }
        );
      }
    }

    const nextClient = v.clientId !== undefined ? v.clientId : v.client_id;
    const nextAudio = v.audioUrl !== undefined ? v.audioUrl : v.audio_url;
    if (nextAudio && !nextAudio.trim().startsWith("/api/files/")) {
      try {
        const parsedUrl = new URL(nextAudio.trim());
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
          return NextResponse.json({ error: "Invalid audio URL scheme" }, { status: 400 });
        }
      } catch {
        return NextResponse.json({ error: "Invalid audio URL" }, { status: 400 });
      }
    }
    const rawShares = v.sharedStaff !== undefined ? v.sharedStaff : v.shared_staff;

    await prisma.$transaction(async (tx) => {
      await tx.note.update({
        where: { id: v.id },
        data: {
          ...(v.title !== undefined ? { title: v.title } : {}),
          ...(v.content !== undefined ? { content: sanitizeNoteHtml(v.content) } : {}),
          ...(nextFolder !== undefined ? { folderId: nextFolder } : {}),
          ...(nextClient !== undefined ? { clientId: nextClient } : {}),
          ...(nextAudio !== undefined ? { audioUrl: nextAudio } : {}),
        },
      });

      if (rawShares !== undefined) {
        await tx.noteAccess.deleteMany({ where: { noteId: v.id } });
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of rawShares) {
          const uid = s.userId ?? s.user_id ?? s.staff_id;
          if (uid) {
            deduped.set(uid, parseLevel(s.permissionLevel ?? s.permission_level));
          }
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
    });

    return NextResponse.json({ id: v.id, success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PUT /api/notes error:", err);
    return NextResponse.json({ error: "Failed to update note" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Note ID is required" }, { status: 400 });
    }

    const perm = await canAccessNote(auth.userId, id, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.note.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("DELETE /api/notes error:", err);
    return NextResponse.json({ error: "Failed to delete note" }, { status: 500 });
  }
}
