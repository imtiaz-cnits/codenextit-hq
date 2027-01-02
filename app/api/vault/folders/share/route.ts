import { NextRequest, NextResponse } from "next/server";
import { SharePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import { canAccessFolder } from "@/lib/vault/access";

const shareRowSchema = z.object({
  user_id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  permission_level: z.string().optional(),
  permissionLevel: z.string().optional(),
});

const postShareSchema = z.object({
  folderId: z.string().uuid().optional(),
  folder_id: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  shares: z.array(shareRowSchema),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const params = new URL(req.url).searchParams;
    const folderId = params.get("folder_id") ?? params.get("client_id");

    if (!folderId) {
      return NextResponse.json({ error: "folder_id is required" }, { status: 400 });
    }

    const perm = await canAccessFolder(auth.userId, folderId, auth.access.isAdmin);
    if (perm !== "EDIT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const accessList = await prisma.vaultFolderAccess.findMany({
      where: { folderId },
      select: { userId: true, permissionLevel: true },
    });

    return NextResponse.json(
      accessList.map((a) => ({
        user_id: a.userId,
        permission_level: a.permissionLevel.toLowerCase(),
      }))
    );
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/vault/folders/share error:", err);
    return NextResponse.json({ error: "Failed to load folder sharing" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = postShareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid share payload" },
        { status: 400 }
      );
    }

    const folderId = parsed.data.folderId ?? parsed.data.folder_id ?? parsed.data.client_id;
    if (!folderId) {
      return NextResponse.json({ error: "folder_id is required" }, { status: 400 });
    }

    const folder = await prisma.vaultFolder.findUnique({
      where: { id: folderId },
      select: { id: true, createdById: true },
    });
    if (!folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    if (!auth.access.isAdmin && folder.createdById !== auth.userId) {
      return NextResponse.json(
        { error: "Forbidden. Only the folder owner or an admin can manage sharing." },
        { status: 403 }
      );
    }

    const deduped = new Map<string, SharePermissionLevel>();
    for (const s of parsed.data.shares) {
      const uid = s.userId ?? s.user_id;
      if (uid) {
        const level =
          String(s.permissionLevel ?? s.permission_level ?? "").toUpperCase() === "EDIT"
            ? SharePermissionLevel.EDIT
            : SharePermissionLevel.VIEW;
        deduped.set(uid, level);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.vaultFolderAccess.deleteMany({ where: { folderId } });
      if (deduped.size > 0) {
        await tx.vaultFolderAccess.createMany({
          data: Array.from(deduped.entries()).map(([userId, permissionLevel]) => ({
            folderId,
            userId,
            permissionLevel,
          })),
        });
      }
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/vault/folders/share error:", err);
    return NextResponse.json({ error: "Failed to update folder sharing" }, { status: 500 });
  }
}
