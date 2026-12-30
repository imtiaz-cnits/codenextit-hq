import { NextRequest, NextResponse } from "next/server";
import { SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import {
  canAccessNoteFolder,
  getAccessibleNoteFolderContext,
  wouldCreateNoteFolderCycle,
} from "@/lib/notes/access";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

const shareEntrySchema = z.object({
  staff_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  permission_level: z.string().optional(),
  permissionLevel: z.string().optional(),
});

const postFolderSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required").max(191),
  parent_id: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  client_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
});

const putFolderSchema = z.object({
  id: z.string().uuid("Valid folder ID is required"),
  name: z.string().trim().min(1).max(191).optional(),
  parent_id: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  client_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  shared_staff: z.array(shareEntrySchema).optional(),
  sharedStaff: z.array(shareEntrySchema).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);

    const [folderContext, allFolders] = await Promise.all([
      getAccessibleNoteFolderContext(auth.userId, auth.access.isAdmin),
      prisma.noteFolder.findMany({
        include: {
          accessList: {
            include: { user: { select: { id: true, name: true } } },
          },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    const visible = allFolders
      .filter((f) => folderContext.navigationFolderIds.has(f.id))
      .map((f) => ({
        id: f.id,
        name: f.name,
        parent_id: f.parentId,
        client_id: f.clientId,
        created_by: f.createdById,
        is_pinned: f.isPinned,
        is_favorite: f.isFavorite,
        created_at: f.createdAt.toISOString(),
        updated_at: f.updatedAt.toISOString(),
        shared_with: f.accessList.map((a) => ({
          staff_id: a.userId,
          full_name: a.user.name,
          permission_level: a.permissionLevel.toLowerCase(),
        })),
      }));

    return NextResponse.json(visible);
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/notes/folders error:", err);
    return NextResponse.json({ error: "Failed to load note folders" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const body: unknown = await req.json();
    const parsed = postFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const parentId = v.parentId ?? v.parent_id ?? null;
    if (parentId) {
      const parentPerm = await canAccessNoteFolder(
        auth.userId,
        parentId,
        auth.access.isAdmin
      );
      if (parentPerm !== "EDIT") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const created = await prisma.noteFolder.create({
      data: {
        name: v.name,
        parentId,
        clientId: v.clientId ?? v.client_id ?? null,
        createdById: auth.userId,
      },
    });

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        parent_id: created.parentId,
        client_id: created.clientId,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/notes/folders error:", err);
    return NextResponse.json({ error: "Failed to create note folder" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const body: unknown = await req.json();
    const parsed = putFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const nextParent =
      v.parentId !== undefined ? v.parentId : v.parent_id !== undefined ? v.parent_id : undefined;

    const [perm, isCycle, targetParentPerm] = await Promise.all([
      canAccessNoteFolder(auth.userId, v.id, auth.access.isAdmin),
      nextParent !== undefined
        ? wouldCreateNoteFolderCycle(v.id, nextParent)
        : Promise.resolve(false),
      nextParent
        ? canAccessNoteFolder(auth.userId, nextParent, auth.access.isAdmin)
        : Promise.resolve("EDIT" as const),
    ]);

    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (nextParent && targetParentPerm !== "EDIT") {
      return NextResponse.json(
        { error: "Forbidden. You do not have edit access to the target parent folder." },
        { status: 403 }
      );
    }
    if (isCycle) {
      return NextResponse.json(
        { error: "Cannot nest a folder inside itself or its subfolders" },
        { status: 400 }
      );
    }

    const nextClient = v.clientId !== undefined ? v.clientId : v.client_id;
    const rawShares = v.sharedStaff !== undefined ? v.sharedStaff : v.shared_staff;

    await prisma.$transaction(async (tx) => {
      if (v.name !== undefined || nextParent !== undefined || nextClient !== undefined) {
        await tx.noteFolder.update({
          where: { id: v.id },
          data: {
            ...(v.name !== undefined ? { name: v.name } : {}),
            ...(nextParent !== undefined ? { parentId: nextParent } : {}),
            ...(nextClient !== undefined ? { clientId: nextClient } : {}),
          },
        });
      }

      if (rawShares !== undefined) {
        await tx.noteFolderAccess.deleteMany({ where: { folderId: v.id } });
        const deduped = new Map<string, SharePermissionLevel>();
        for (const s of rawShares) {
          const uid = s.userId ?? s.user_id ?? s.staff_id;
          if (uid) {
            const level =
              String(s.permissionLevel ?? s.permission_level ?? "").toUpperCase() === "EDIT"
                ? SharePermissionLevel.EDIT
                : SharePermissionLevel.VIEW;
            deduped.set(uid, level);
          }
        }
        if (deduped.size > 0) {
          await tx.noteFolderAccess.createMany({
            data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
              folderId: v.id,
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
    console.error("PUT /api/notes/folders error:", err);
    return NextResponse.json({ error: "Failed to update folder" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireModule("notes", req.headers);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Folder ID is required" }, { status: 400 });
    }

    const [perm, childCount, noteCount] = await Promise.all([
      canAccessNoteFolder(auth.userId, id, auth.access.isAdmin),
      prisma.noteFolder.count({ where: { parentId: id } }),
      prisma.note.count({ where: { folderId: id } }),
    ]);

    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (childCount > 0 || noteCount > 0) {
      return NextResponse.json(
        { error: "Folder is not empty. Move or delete its contents first." },
        { status: 400 }
      );
    }

    await prisma.noteFolder.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("DELETE /api/notes/folders error:", err);
    return NextResponse.json({ error: "Failed to delete folder" }, { status: 500 });
  }
}
