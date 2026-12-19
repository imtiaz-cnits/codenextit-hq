import { NextRequest, NextResponse } from "next/server";
import { SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import {
  canAccessFolder,
  getAccessibleVaultFolderContext,
  wouldCreateFolderCycle,
} from "@/lib/vault/access";

const postFolderSchema = z.object({
  name: z.string().trim().min(1).max(191).optional(),
  company_name: z.string().trim().min(1).max(191).optional(),
  parentId: z.string().uuid().optional().nullable(),
  parent_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
});

const putFolderSchema = z.object({
  id: z.string().uuid("Valid folder ID is required"),
  name: z.string().trim().min(1).max(191).optional(),
  company_name: z.string().trim().min(1).max(191).optional(),
  parentId: z.string().uuid().optional().nullable(),
  parent_id: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);

    const [folderContext, folders] = await Promise.all([
      getAccessibleVaultFolderContext(auth.userId, auth.access.isAdmin),
      prisma.vaultFolder.findMany({
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      }),
    ]);

    const visible = folders
      .filter((f) => folderContext.navigationFolderIds.has(f.id))
      .map((f) => {
        const perm = folderContext.folderPermissions.get(f.id);
        return {
          id: f.id,
          name: f.name,
          company_name: f.name, // Backward-compatible alias
          parent_id: f.parentId,
          client_id: f.clientId,
          is_system: f.isSystem,
          created_by: f.createdById,
          permission_level: perm ? perm.toLowerCase() : "view",
        };
      });

    return NextResponse.json(visible);
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/vault/folders error:", err);
    return NextResponse.json({ error: "Failed to fetch vault folders" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = postFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid folder payload" },
        { status: 400 }
      );
    }

    const folderName = (parsed.data.name ?? parsed.data.company_name ?? "").trim();
    if (!folderName) {
      return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
    }

    const parentId = parsed.data.parentId ?? parsed.data.parent_id ?? null;
    if (parentId) {
      const parentPerm = await canAccessFolder(auth.userId, parentId, auth.access.isAdmin);
      if (parentPerm !== "EDIT") {
        return NextResponse.json(
          { error: "Forbidden. You do not have edit access to the parent folder." },
          { status: 403 }
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const folder = await tx.vaultFolder.create({
        data: {
          name: folderName,
          parentId,
          clientId: parsed.data.clientId ?? null,
          createdById: auth.userId,
        },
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

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        company_name: created.name,
        parent_id: created.parentId,
        permission_level: "edit",
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/vault/folders error:", err);
    return NextResponse.json({ error: "Failed to create folder" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = putFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid folder payload" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const folderName = (v.name ?? v.company_name ?? "").trim();
    if (!folderName) {
      return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
    }

    const nextParentId =
      v.parentId !== undefined ? v.parentId : v.parent_id !== undefined ? v.parent_id : undefined;

    const [folder, perm, isCycle] = await Promise.all([
      prisma.vaultFolder.findUnique({ where: { id: v.id }, select: { id: true, isSystem: true } }),
      canAccessFolder(auth.userId, v.id, auth.access.isAdmin),
      nextParentId !== undefined
        ? wouldCreateFolderCycle(v.id, nextParentId)
        : Promise.resolve(false),
    ]);

    if (!folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }
    if (folder.isSystem) {
      return NextResponse.json({ error: "System folder cannot be renamed" }, { status: 403 });
    }
    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (isCycle) {
      return NextResponse.json(
        { error: "Cannot move a folder into itself or a subfolder" },
        { status: 400 }
      );
    }

    const updated = await prisma.vaultFolder.update({
      where: { id: v.id },
      data: {
        name: folderName,
        ...(nextParentId !== undefined ? { parentId: nextParentId } : {}),
        ...(v.clientId !== undefined ? { clientId: v.clientId } : {}),
      },
    });

    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      company_name: updated.name,
      parent_id: updated.parentId,
    });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PUT /api/vault/folders error:", err);
    return NextResponse.json({ error: "Failed to update folder" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Folder ID is required" }, { status: 400 });
    }

    const [folder, perm, childCount, credCount] = await Promise.all([
      prisma.vaultFolder.findUnique({
        where: { id },
        select: { id: true, isSystem: true, createdById: true },
      }),
      canAccessFolder(auth.userId, id, auth.access.isAdmin),
      prisma.vaultFolder.count({ where: { parentId: id } }),
      prisma.vaultCredential.count({ where: { folderId: id } }),
    ]);

    if (!folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }
    if (folder.isSystem) {
      return NextResponse.json({ error: "System folder cannot be deleted" }, { status: 403 });
    }
    if (!auth.access.isAdmin && folder.createdById !== auth.userId && perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (childCount > 0 || credCount > 0) {
      return NextResponse.json(
        { error: "Folder is not empty. Move or remove its contents first." },
        { status: 400 }
      );
    }

    await prisma.vaultFolder.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("DELETE /api/vault/folders error:", err);
    return NextResponse.json({ error: "Failed to delete folder" }, { status: 500 });
  }
}
