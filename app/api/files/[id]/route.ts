import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import type { FileScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getEffectivePermissions, getServerSession, type EffectiveAccess } from "@/lib/rbac";
import { getStorageProvider } from "@/lib/storage";

const INLINE_SAFE_MIME_PREFIXES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "audio/",
  "application/pdf",
];

/**
 * Strictly safe raster image types permitted for unauthenticated BRANDING logos (e.g. /login).
 * Explicitly excludes `image/svg+xml` and all scriptable formats.
 */
const PUBLIC_BRANDING_SAFE_MIMES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/avif",
]);

function normalizeMime(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

function isSafePublicBrandingMime(mimeType: string): boolean {
  return PUBLIC_BRANDING_SAFE_MIMES.has(normalizeMime(mimeType));
}

function isInlineSafeMime(mimeType: string): boolean {
  const lower = normalizeMime(mimeType);
  if (
    lower.includes("svg") ||
    lower.includes("html") ||
    lower.includes("xml") ||
    lower.includes("javascript")
  ) {
    return false;
  }
  return INLINE_SAFE_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? lower.startsWith(prefix) : lower === prefix
  );
}

function sanitizeHeaderFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, "_");
}

async function canAccessVaultAttachment(
  userId: string,
  access: EffectiveAccess,
  fileId: string,
  entityId: string | null
): Promise<boolean> {
  if (!access.isStaff) return false;
  if (!access.isSuperAdmin && !access.permissions.includes("vault")) return false;
  if (access.isAdmin) return true;

  const credential = entityId
    ? await prisma.vaultCredential.findUnique({
        where: { id: entityId },
        select: { id: true, createdById: true, folderId: true },
      })
    : await prisma.vaultCredential.findFirst({
        where: { attachmentFileId: fileId },
        select: { id: true, createdById: true, folderId: true },
      });

  if (!credential) return false;
  if (credential.createdById === userId) return true;

  const [credShare, folderShare, folder] = await Promise.all([
    prisma.vaultCredentialAccess.findUnique({
      where: { credentialId_userId: { credentialId: credential.id, userId } },
      select: { id: true },
    }),
    credential.folderId
      ? prisma.vaultFolderAccess.findUnique({
          where: { folderId_userId: { folderId: credential.folderId, userId } },
          select: { id: true },
        })
      : Promise.resolve(null),
    credential.folderId
      ? prisma.vaultFolder.findUnique({
          where: { id: credential.folderId },
          select: { createdById: true },
        })
      : Promise.resolve(null),
  ]);

  return Boolean(credShare || folderShare || folder?.createdById === userId);
}

async function canAccessNoteAsset(
  userId: string,
  access: EffectiveAccess,
  entityId: string | null
): Promise<boolean> {
  if (!access.isStaff) return false;
  if (!access.isSuperAdmin && !access.permissions.includes("notes")) return false;
  if (access.isAdmin || !entityId) return true;

  const note = await prisma.note.findUnique({
    where: { id: entityId },
    select: { id: true, createdById: true, folderId: true },
  });

  if (!note) return false;
  if (note.createdById === userId) return true;

  const [noteShare, folderShare] = await Promise.all([
    prisma.noteAccess.findUnique({
      where: { noteId_userId: { noteId: note.id, userId } },
      select: { id: true },
    }),
    note.folderId
      ? prisma.noteFolderAccess.findUnique({
          where: { folderId_userId: { folderId: note.folderId, userId } },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  return Boolean(noteShare || folderShare);
}

async function canAccessPaymentProof(
  userId: string,
  userClientId: string | null,
  access: EffectiveAccess,
  fileId: string,
  entityId: string | null,
  uploadedById: string | null
): Promise<boolean> {
  if (access.isStaff) {
    return (
      access.isAdmin ||
      access.permissions.includes("finance_invoices") ||
      access.permissions.includes("billing_services")
    );
  }

  if (uploadedById === userId) return true;
  if (!access.isClient || !userClientId) return false;

  const payment = entityId
    ? await prisma.payment.findUnique({
        where: { id: entityId },
        select: { clientId: true },
      })
    : await prisma.payment.findFirst({
        where: { proofFileId: fileId },
        select: { clientId: true },
      });

  return Boolean(payment && payment.clientId === userClientId);
}

async function canAccessTicketAttachment(
  userId: string,
  userClientId: string | null,
  access: EffectiveAccess,
  entityId: string | null,
  uploadedById: string | null
): Promise<boolean> {
  if (access.isStaff) {
    return access.isSuperAdmin || access.permissions.includes("support_tickets");
  }

  if (uploadedById === userId) return true;
  if (!access.isClient || !userClientId || !entityId) return false;

  const ticket = await prisma.ticket.findUnique({
    where: { id: entityId },
    select: { clientId: true },
  });

  return Boolean(ticket && ticket.clientId === userClientId);
}

async function authorizeStoredFile(params: {
  scope: FileScope;
  fileId: string;
  entityId: string | null;
  uploadedById: string | null;
  userId: string;
  userClientId: string | null;
  access: EffectiveAccess;
}): Promise<boolean> {
  const { scope, fileId, entityId, uploadedById, userId, userClientId, access } = params;

  switch (scope) {
    case "BRANDING":
    case "AVATAR":
      return access.isStaff || access.isClient;
    case "VAULT_ATTACHMENT":
      return canAccessVaultAttachment(userId, access, fileId, entityId);
    case "NOTE_ASSET":
      return canAccessNoteAsset(userId, access, entityId);
    case "PAYMENT_PROOF":
      return canAccessPaymentProof(userId, userClientId, access, fileId, entityId, uploadedById);
    case "TICKET_ATTACHMENT":
      return canAccessTicketAttachment(userId, userClientId, access, entityId, uploadedById);
    case "GENERAL":
    default:
      return access.isStaff || uploadedById === userId;
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "File ID is required" }, { status: 400 });
    }

    const [storedFile, session] = await Promise.all([
      prisma.storedFile.findUnique({ where: { id } }),
      getServerSession(req.headers),
    ]);

    const isPublicBrandingAsset = Boolean(
      storedFile &&
        storedFile.scope === "BRANDING" &&
        isSafePublicBrandingMime(storedFile.mimeType)
    );

    if (!isPublicBrandingAsset) {
      if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      if (!storedFile) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }

      const [access, userRecord] = await Promise.all([
        getEffectivePermissions(session.user.id),
        prisma.user.findUnique({
          where: { id: session.user.id },
          select: { clientId: true, isActive: true },
        }),
      ]);

      if (!userRecord?.isActive) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const allowed = await authorizeStoredFile({
        scope: storedFile.scope,
        fileId: storedFile.id,
        entityId: storedFile.entityId,
        uploadedById: storedFile.uploadedById,
        userId: session.user.id,
        userClientId: userRecord.clientId,
        access,
      });

      if (!allowed) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (!storedFile) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const provider = getStorageProvider(storedFile.driver);
    const { stream, sizeBytes } = await provider.getStream(storedFile.storageKey);

    const forceDownload = req.nextUrl.searchParams.get("download") === "1";
    const dispositionType =
      !forceDownload && isInlineSafeMime(storedFile.mimeType) ? "inline" : "attachment";
    const safeName = sanitizeHeaderFilename(storedFile.originalName);
    const encodedName = encodeURIComponent(storedFile.originalName);

    const responseHeaders = new Headers({
      "Content-Type": storedFile.mimeType || "application/octet-stream",
      "Content-Disposition": `${dispositionType}; filename="${safeName}"; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": isPublicBrandingAsset ? "public, max-age=3600" : "private, no-store",
    });

    const contentLength = sizeBytes ?? storedFile.sizeBytes;
    if (contentLength > 0) {
      responseHeaders.set("Content-Length", String(contentLength));
    }

    const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
    return new NextResponse(webStream, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return NextResponse.json({ error: "Stored file missing on disk" }, { status: 404 });
    }
    console.error("GET /api/files/[id] error:", err);
    return NextResponse.json({ error: "Failed to stream file" }, { status: 500 });
  }
}
