import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { decryptPassword } from "@/lib/crypto-server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import { canAccessCredential } from "@/lib/vault/access";

const decryptBodySchema = z.object({
  id: z.string().uuid("Valid credential ID is required"),
  action: z.enum(["view", "copy", "VIEWED", "COPIED"]).optional().default("view"),
});

function extractIp(req: NextRequest): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim().slice(0, 64) ?? null;
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) ?? null;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireModule("vault", req.headers);
    const body: unknown = await req.json();
    const parsed = decryptBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const { id, action } = parsed.data;
    const perm = await canAccessCredential(auth.userId, id, auth.access.isAdmin);
    if (perm === null) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this credential." },
        { status: 403 }
      );
    }

    const cred = await prisma.vaultCredential.findUnique({
      where: { id },
      select: { id: true, encryptedPassword: true },
    });
    if (!cred) {
      return NextResponse.json({ error: "Credential not found" }, { status: 404 });
    }

    let decrypted = "";
    try {
      decrypted = decryptPassword(cred.encryptedPassword);
    } catch {
      return NextResponse.json(
        { error: "Failed to decrypt password. Verify VAULT_ENCRYPTION_KEY configuration." },
        { status: 500 }
      );
    }

    const normalizedAction =
      action.toLowerCase() === "copy" || action === "COPIED" ? "COPIED" : "VIEWED";

    await prisma.vaultAuditLog.create({
      data: {
        credentialId: cred.id,
        userId: auth.userId,
        action: normalizedAction,
        ipAddress: extractIp(req),
      },
    });

    return NextResponse.json({ password: decrypted });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/vault/credentials/decrypt error:", err);
    return NextResponse.json({ error: "Failed to decrypt credential" }, { status: 500 });
  }
}
