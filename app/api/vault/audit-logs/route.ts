import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireAdmin } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req.headers);

    const logs = await prisma.vaultAuditLog.findMany({
      include: {
        user: { select: { name: true } },
        credential: {
          select: {
            title: true,
            folderId: true,
            folder: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    });

    return NextResponse.json(
      logs.map((l) => ({
        id: l.id,
        staff_name: l.user?.name ?? "Unknown Staff",
        credential_title: l.credential?.title ?? "Deleted Credential",
        folder_name: l.credential?.folder?.name ?? "Personal / Unfiled",
        action: l.action,
        ip_address: l.ipAddress,
        created_at: l.createdAt.toISOString(),
      }))
    );
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/vault/audit-logs error:", err);
    return NextResponse.json({ error: "Failed to load audit logs" }, { status: 500 });
  }
}
