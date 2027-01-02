import { createReadStream } from "fs";
import { mkdir, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import type { PutObjectParams, PutObjectResult, StorageProvider, StoredStreamResult } from "./types";

function getStorageRoot(): string {
  const configured = process.env.STORAGE_LOCAL_DIR?.trim() || "./storage";
  return path.resolve(process.cwd(), configured);
}

/**
 * Resolves a storage key strictly inside the configured storage root.
 * Rejects path traversal attempts (e.g., "..", null bytes, absolute paths).
 */
function resolveSafePath(storageKey: string): string {
  if (!storageKey || storageKey.includes("\0")) {
    throw new Error("Invalid storage key");
  }

  const normalizedKey = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalizedKey || normalizedKey.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new Error("Invalid storage key path segment");
  }

  const root = getStorageRoot();
  const resolved = path.resolve(root, normalizedKey);
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;

  if (resolved !== root && !resolved.startsWith(rootWithSep)) {
    throw new Error("Path traversal blocked");
  }

  return resolved;
}

export class LocalDiskStorageProvider implements StorageProvider {
  readonly driver = "LOCAL" as const;

  async put(params: PutObjectParams): Promise<PutObjectResult> {
    const filePath = resolveSafePath(params.storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    const buffer = Buffer.isBuffer(params.body) ? params.body : Buffer.from(params.body);
    await writeFile(filePath, buffer);
    return {
      storageKey: params.storageKey,
      sizeBytes: buffer.byteLength,
    };
  }

  async getStream(storageKey: string): Promise<StoredStreamResult> {
    const filePath = resolveSafePath(storageKey);
    const info = await stat(filePath);
    if (!info.isFile()) {
      throw new Error("Stored object is not a file");
    }
    return {
      stream: createReadStream(filePath),
      sizeBytes: info.size,
    };
  }

  async delete(storageKey: string): Promise<void> {
    const filePath = resolveSafePath(storageKey);
    try {
      await unlink(filePath);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT") {
        throw err;
      }
    }
  }
}
