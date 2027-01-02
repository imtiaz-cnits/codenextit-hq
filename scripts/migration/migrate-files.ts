import { createHash } from "crypto";
import path from "path";
import type { FileScope } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LocalDiskStorageProvider } from "../../lib/storage/local-disk";
import { addWarning, recordStat } from "./utils";
import type { MigrationContext } from "./types";

interface BucketConfig {
  bucket: string;
  scope: FileScope;
}

const STORAGE_BUCKETS: readonly BucketConfig[] = [
  { bucket: "vault_attachments", scope: "VAULT_ATTACHMENT" },
  { bucket: "note_assets", scope: "NOTE_ASSET" },
  { bucket: "branding", scope: "BRANDING" },
  { bucket: "avatars", scope: "AVATAR" },
];

interface ListedObject {
  bucket: string;
  objectPath: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".webm": "audio/webm",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".json": "application/json",
  ".zip": "application/zip",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function guessMimeType(filename: string, metadataMime?: string | null): string {
  if (metadataMime && metadataMime.trim()) {
    return metadataMime.trim().slice(0, 128);
  }
  const ext = path.extname(filename).toLowerCase();
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}

function buildSafeStorageKey(scope: FileScope, bucket: string, objectPath: string): string {
  const safeSegments = objectPath
    .replace(/\\/g, "/")
    .split("/")
    .map((seg) => seg.trim().replace(/[<>:"|?*\0]/g, "_"))
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..");

  const prefix = `migrated/${scope.toLowerCase()}/${bucket}`;
  const rawKey = `${prefix}/${safeSegments.join("/")}`;
  if (rawKey.length <= 245) {
    return rawKey;
  }

  const ext = path.extname(safeSegments[safeSegments.length - 1] ?? "").slice(0, 16);
  const hash = createHash("sha256").update(rawKey).digest("hex").slice(0, 24);
  const baseName = (safeSegments[safeSegments.length - 1] ?? "file")
    .slice(0, 64)
    .replace(/\.[^.]+$/, "");
  return `${prefix}/${baseName}_${hash}${ext}`.slice(0, 250);
}

function extractBucketRelativePath(sourceUrl: string, bucket: string): string | null {
  const trimmed = sourceUrl.trim();
  if (!trimmed) return null;

  // Handle full Supabase Storage URLs: .../storage/v1/object/(public|sign|authenticated)/<bucket>/<path>
  const markerRegex = new RegExp(
    `/storage/v1/object/(?:public|sign|authenticated)/${bucket}/(.+?)(?:\\?.*)?$`,
    "i"
  );
  const match = markerRegex.exec(trimmed);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).replace(/^\/+/, "");
    } catch {
      return match[1].replace(/^\/+/, "");
    }
  }

  // Handle bucket-prefixed relative path: "<bucket>/<path>"
  if (trimmed.startsWith(`${bucket}/`)) {
    return trimmed.slice(bucket.length + 1).replace(/^\/+/, "");
  }

  // Handle raw relative path (not an external HTTP URL)
  if (!/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^\/+/, "");
  }

  return null;
}

/**
 * Recursively lists all file objects in a Supabase Storage bucket (strictly READ-ONLY).
 */
async function listBucketObjects(
  supabase: SupabaseClient,
  bucket: string,
  prefix = "",
  visitedPrefixes = new Set<string>()
): Promise<{ objects: ListedObject[]; bucketMissing: boolean; error?: string }> {
  if (visitedPrefixes.has(prefix)) {
    return { objects: [], bucketMissing: false };
  }
  visitedPrefixes.add(prefix);

  const objects: ListedObject[] = [];
  const limit = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, {
      limit,
      offset,
      sortBy: { column: "name", order: "asc" },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("not found") || msg.includes("does not exist")) {
        return { objects: [], bucketMissing: true };
      }
      return { objects, bucketMissing: false, error: error.message };
    }

    const entries = data ?? [];
    for (const entry of entries) {
      if (!entry.name || entry.name === ".emptyFolderPlaceholder") continue;
      const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;

      // Supabase Storage returns id === null for virtual subfolders
      if (entry.id === null) {
        const nested = await listBucketObjects(supabase, bucket, fullPath, visitedPrefixes);
        if (nested.error) {
          return { objects, bucketMissing: false, error: nested.error };
        }
        objects.push(...nested.objects);
      } else {
        const meta = (entry.metadata ?? {}) as Record<string, unknown>;
        const mime = typeof meta.mimetype === "string" ? meta.mimetype : null;
        const size = typeof meta.size === "number" ? meta.size : 0;
        objects.push({
          bucket,
          objectPath: fullPath,
          name: entry.name,
          mimeType: guessMimeType(entry.name, mime),
          sizeBytes: size,
        });
      }
    }

    if (entries.length < limit) {
      break;
    }
    offset += limit;
  }

  return { objects, bucketMissing: false };
}

/**
 * Optional `--with-files` storage migration:
 * Downloads objects from Supabase Storage buckets (read-only) into `LocalDiskStorageProvider`
 * (`./storage`), registers `StoredFile` rows in MySQL, and links Workspace logo, Vault
 * attachments, and Note audio FKs where matching URLs exist.
 */
export async function migrateStorageFiles(ctx: MigrationContext): Promise<void> {
  const storage = new LocalDiskStorageProvider();
  const bucketPathToFileId = new Map<string, string>();

  for (const cfg of STORAGE_BUCKETS) {
    const listed = await listBucketObjects(ctx.supabase, cfg.bucket);
    if (listed.bucketMissing) {
      recordStat(ctx, {
        table: `storage:${cfg.bucket}`,
        sourceRows: 0,
        upserted: 0,
        skipped: 0,
        note: "bucket not found (skipped)",
      });
      continue;
    }

    if (listed.error) {
      addWarning(ctx, `storage:${cfg.bucket} list error: ${listed.error}`);
      recordStat(ctx, {
        table: `storage:${cfg.bucket}`,
        sourceRows: listed.objects.length,
        upserted: 0,
        skipped: listed.objects.length,
        note: "list error",
      });
      continue;
    }

    if (ctx.options.dryRun) {
      recordStat(ctx, {
        table: `storage:${cfg.bucket}`,
        sourceRows: listed.objects.length,
        upserted: 0,
        skipped: 0,
        note: "dry-run (objects listed, not downloaded)",
      });
      continue;
    }

    let upserted = 0;
    let skipped = 0;

    for (const obj of listed.objects) {
      const { data: blob, error: dlError } = await ctx.supabase.storage
        .from(cfg.bucket)
        .download(obj.objectPath);

      if (dlError || !blob) {
        addWarning(
          ctx,
          `storage:${cfg.bucket}/${obj.objectPath} download failed: ${dlError?.message ?? "empty blob"}`
        );
        skipped += 1;
        continue;
      }

      const buffer = Buffer.from(await blob.arrayBuffer());
      const storageKey = buildSafeStorageKey(cfg.scope, cfg.bucket, obj.objectPath);
      const mimeType = guessMimeType(obj.name, blob.type || obj.mimeType);

      const putResult = await storage.put({
        storageKey,
        body: buffer,
        contentType: mimeType,
      });

      const stored = await ctx.prisma.storedFile.upsert({
        where: { storageKey },
        update: {
          driver: "LOCAL",
          originalName: obj.name.slice(0, 255),
          mimeType: mimeType.slice(0, 128),
          sizeBytes: putResult.sizeBytes,
          scope: cfg.scope,
        },
        create: {
          driver: "LOCAL",
          storageKey,
          originalName: obj.name.slice(0, 255),
          mimeType: mimeType.slice(0, 128),
          sizeBytes: putResult.sizeBytes,
          scope: cfg.scope,
        },
      });

      bucketPathToFileId.set(`${cfg.bucket}/${obj.objectPath}`, stored.id);
      upserted += 1;
    }

    recordStat(ctx, {
      table: `storage:${cfg.bucket}`,
      sourceRows: listed.objects.length,
      upserted,
      skipped,
    });
  }

  if (ctx.options.dryRun || bucketPathToFileId.size === 0) {
    return;
  }

  // Link back WorkspaceSetting.logoFileId
  const ws = await ctx.prisma.workspaceSetting.findUnique({
    where: { singletonKey: "default" },
    select: { id: true, logoUrl: true, logoFileId: true },
  });
  const logoUrl = ctx.workspaceLogoUrl ?? ws?.logoUrl ?? null;
  if (ws && logoUrl && !ws.logoFileId) {
    const rel = extractBucketRelativePath(logoUrl, "branding");
    const fileId = rel ? bucketPathToFileId.get(`branding/${rel}`) : undefined;
    if (fileId) {
      await Promise.all([
        ctx.prisma.workspaceSetting.update({
          where: { id: ws.id },
          data: { logoFileId: fileId, logoUrl: `/api/files/${fileId}` },
        }),
        ctx.prisma.storedFile.update({
          where: { id: fileId },
          data: { entityId: ws.id },
        }),
      ]);
    }
  }

  // Link back VaultCredential.attachmentFileId
  for (const link of ctx.pendingVaultAttachments) {
    if (!ctx.vaultCredentialIds.has(link.entityId)) continue;
    const rel = extractBucketRelativePath(link.sourceUrl, "vault_attachments");
    const fileId = rel ? bucketPathToFileId.get(`vault_attachments/${rel}`) : undefined;
    if (!fileId) continue;

    await Promise.all([
      ctx.prisma.vaultCredential.update({
        where: { id: link.entityId },
        data: { attachmentFileId: fileId },
      }),
      ctx.prisma.storedFile.update({
        where: { id: fileId },
        data: {
          entityId: link.entityId,
          ...(link.originalName ? { originalName: link.originalName.slice(0, 255) } : {}),
        },
      }),
    ]);
  }

  // Link back Note.audioFileId (from current run + existing DB notes missing audioFileId)
  const noteLinks = [...ctx.pendingNoteAudios];
  if (noteLinks.length === 0) {
    const dbNotes = await ctx.prisma.note.findMany({
      where: { audioUrl: { not: null }, audioFileId: null },
      select: { id: true, audioUrl: true },
    });
    for (const n of dbNotes) {
      if (n.audioUrl) {
        noteLinks.push({ entityId: n.id, sourceUrl: n.audioUrl, originalName: null });
      }
    }
  }

  for (const link of noteLinks) {
    const rel = extractBucketRelativePath(link.sourceUrl, "note_assets");
    const fileId = rel ? bucketPathToFileId.get(`note_assets/${rel}`) : undefined;
    if (!fileId) continue;

    await Promise.all([
      ctx.prisma.note.update({
        where: { id: link.entityId },
        data: { audioFileId: fileId, audioUrl: `/api/files/${fileId}` },
      }),
      ctx.prisma.storedFile.update({
        where: { id: fileId },
        data: { entityId: link.entityId },
      }),
    ]);
  }
}
