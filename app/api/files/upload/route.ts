import crypto from "crypto";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import type { FileScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessProject } from "@/lib/projects/access";
import { getEffectivePermissions, getServerSession, type EffectiveAccess } from "@/lib/rbac";
import { getActiveStorageDriver, getStorageProvider } from "@/lib/storage";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const VALID_SCOPES = new Set<FileScope>([
  "VAULT_ATTACHMENT",
  "NOTE_ASSET",
  "PAYMENT_PROOF",
  "BRANDING",
  "PROJECT_ATTACHMENT",
  "AVATAR",
  "GENERAL",
]);

const CLIENT_ALLOWED_SCOPES = new Set<FileScope>(["PAYMENT_PROOF"]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FORBIDDEN_EXTENSIONS = new Set<string>([
  ".html",
  ".htm",
  ".xhtml",
  ".svg",
  ".svgz",
  ".xml",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".php",
  ".phtml",
  ".exe",
  ".dll",
  ".msi",
  ".bat",
  ".cmd",
  ".ps1",
  ".sh",
  ".bash",
  ".vbs",
  ".jar",
  ".com",
  ".scr",
]);

const RASTER_BRANDING_MIMES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/avif",
]);

const AVATAR_MIMES = new Set<string>(["image/png", "image/jpeg", "image/webp", "image/avif"]);

const BASE_PROOF_AND_TICKET_MIMES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

const EXTENDED_DOCUMENT_MIMES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "audio/webm",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "image/avif": "avif",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "audio/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
};

function parseScope(raw: FormDataEntryValue | null): FileScope | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toUpperCase() as FileScope;
  return VALID_SCOPES.has(normalized) ? normalized : null;
}

function normalizeMime(mime: string): string {
  return mime.split(";")[0].trim().toLowerCase();
}

function getAllowedMimesForScope(scope: FileScope): Set<string> {
  switch (scope) {
    case "BRANDING":
      return RASTER_BRANDING_MIMES;
    case "AVATAR":
      return AVATAR_MIMES;
    case "PAYMENT_PROOF":
      return BASE_PROOF_AND_TICKET_MIMES;
    case "VAULT_ATTACHMENT":
    case "NOTE_ASSET":
    case "PROJECT_ATTACHMENT":
    case "GENERAL":
    default:
      return EXTENDED_DOCUMENT_MIMES;
  }
}

function canUploadForScope(access: EffectiveAccess, scope: FileScope): boolean {
  if (!access.isStaff && !access.isClient) {
    return false;
  }

  // Client portal users may ONLY upload payment proofs
  if (access.isClient && !access.isStaff) {
    return CLIENT_ALLOWED_SCOPES.has(scope);
  }

  switch (scope) {
    case "BRANDING":
      return access.isAdmin;
    case "VAULT_ATTACHMENT":
      return access.isStaff && (access.isSuperAdmin || access.permissions.includes("vault"));
    case "NOTE_ASSET":
      return access.isStaff && (access.isSuperAdmin || access.permissions.includes("notes"));
    case "PAYMENT_PROOF":
      return (
        access.isStaff &&
        (access.isAdmin ||
          access.permissions.includes("finance_invoices") ||
          access.permissions.includes("billing_services"))
      );
    case "PROJECT_ATTACHMENT":
      return (
        access.isStaff &&
        (access.isSuperAdmin || access.permissions.includes("projects"))
      );
    case "AVATAR":
    case "GENERAL":
      return access.isStaff;
    default:
      return false;
  }
}

function sanitizeOriginalFilename(rawName: string): string {
  const base = path.basename(rawName || "upload");
  const cleaned = base.replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g, "_").trim();
  const safe = cleaned.length > 0 ? cleaned : "upload";
  return safe.length > 255 ? safe.slice(0, 255) : safe;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(req.headers);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [access, userRecord] = await Promise.all([
      getEffectivePermissions(session.user.id),
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { isActive: true, clientId: true },
      }),
    ]);

    if (!userRecord?.isActive) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart/form-data request body" },
        { status: 400 }
      );
    }

    const scope = parseScope(formData.get("scope"));
    if (!scope) {
      return NextResponse.json(
        {
          error:
            "Invalid or missing scope. Allowed scopes: VAULT_ATTACHMENT, NOTE_ASSET, PAYMENT_PROOF, BRANDING, PROJECT_ATTACHMENT, AVATAR, GENERAL.",
        },
        { status: 400 }
      );
    }

    if (!canUploadForScope(access, scope)) {
      return NextResponse.json(
        { error: `Forbidden. You do not have permission to upload files for scope "${scope}".` },
        { status: 403 }
      );
    }

    const rawEntityId = formData.get("entityId");
    let entityId: string | null = null;
    if (typeof rawEntityId === "string" && rawEntityId.trim().length > 0) {
      const candidate = rawEntityId.trim();
      if (!UUID_REGEX.test(candidate)) {
        return NextResponse.json({ error: "Invalid entityId format (expected UUID)" }, { status: 400 });
      }
      entityId = candidate;
    }

    // Enforce project ID + per-project ACL for PROJECT_ATTACHMENT uploads
    if (scope === "PROJECT_ATTACHMENT") {
      if (!entityId) {
        return NextResponse.json(
          { error: "entityId (projectId) is required for PROJECT_ATTACHMENT uploads" },
          { status: 400 }
        );
      }
      const allowedProject = await canAccessProject(
        { userId: session.user.id, access },
        entityId
      );
      if (!allowedProject) {
        return NextResponse.json(
          { error: "Forbidden. You do not have access to this project." },
          { status: 403 }
        );
      }
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "A file upload is required" }, { status: 400 });
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json({ error: "Uploaded file is empty" }, { status: 400 });
    }

    if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 10 MB" },
        { status: 413 }
      );
    }

    const originalName = sanitizeOriginalFilename(fileEntry.name);
    const originalExt = path.extname(originalName).toLowerCase();
    if (originalExt && FORBIDDEN_EXTENSIONS.has(originalExt)) {
      return NextResponse.json(
        { error: `File type "${originalExt}" is not permitted for security reasons` },
        { status: 400 }
      );
    }

    const normalizedMime = normalizeMime(fileEntry.type);
    const allowedMimes = getAllowedMimesForScope(scope);
    if (
      !normalizedMime ||
      normalizedMime.includes("html") ||
      normalizedMime.includes("svg") ||
      normalizedMime.includes("javascript") ||
      !allowedMimes.has(normalizedMime)
    ) {
      return NextResponse.json(
        {
          error: `Unsupported or disallowed MIME type "${normalizedMime || "unknown"}" for scope "${scope}"`,
        },
        { status: 400 }
      );
    }

    const safeExt = MIME_TO_EXTENSION[normalizedMime];
    if (!safeExt) {
      return NextResponse.json({ error: "Unsupported file format" }, { status: 400 });
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.byteLength <= 0 || buffer.byteLength > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 10 MB" },
        { status: 413 }
      );
    }

    const now = new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const storageKey = `${scope.toLowerCase()}/${yyyy}/${mm}/${crypto.randomUUID()}.${safeExt}`;

    const driver = getActiveStorageDriver();
    const provider = getStorageProvider(driver);

    const putResult = await provider.put({
      storageKey,
      body: buffer,
      contentType: normalizedMime,
    });

    try {
      const record = await prisma.storedFile.create({
        data: {
          driver,
          storageKey: putResult.storageKey,
          originalName,
          mimeType: normalizedMime,
          sizeBytes: putResult.sizeBytes,
          scope,
          entityId,
          uploadedById: session.user.id,
        },
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          scope: true,
        },
      });

      return NextResponse.json(
        {
          id: record.id,
          originalName: record.originalName,
          mimeType: record.mimeType,
          sizeBytes: record.sizeBytes,
          scope: record.scope,
          url: `/api/files/${record.id}`,
        },
        { status: 201 }
      );
    } catch (dbErr: unknown) {
      // Prevent orphaned blobs on disk/R2 if database insert fails
      await provider.delete(putResult.storageKey).catch((cleanupErr: unknown) => {
        console.error("Failed to clean up orphaned file after DB error:", cleanupErr);
      });
      throw dbErr;
    }
  } catch (err: unknown) {
    console.error("POST /api/files/upload error:", err);
    return NextResponse.json({ error: "Failed to upload file" }, { status: 500 });
  }
}
