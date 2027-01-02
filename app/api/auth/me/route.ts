import { NextRequest, NextResponse } from "next/server";
import type { AuthMeResponse } from "@/lib/auth-types";
import { prisma } from "@/lib/prisma";
import { getEffectivePermissions, getServerSession } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(req.headers);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [access, dbUser] = await Promise.all([
      getEffectivePermissions(session.user.id),
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          designation: true,
          isActive: true,
          clientId: true,
        },
      }),
    ]);

    if (!dbUser || !dbUser.isActive) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload: AuthMeResponse = {
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        image: dbUser.image,
        designation: dbUser.designation,
        isActive: dbUser.isActive,
        clientId: dbUser.clientId,
      },
      roles: access.roles,
      permissions: access.permissions,
      isStaff: access.isStaff,
      isAdmin: access.isAdmin,
      isSuperAdmin: access.isSuperAdmin,
      isClient: access.isClient,
      clientId: dbUser.clientId,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ error: "Failed to resolve session" }, { status: 500 });
  }
}
