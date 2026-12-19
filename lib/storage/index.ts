import { LocalDiskStorageProvider } from "./local-disk";
import { R2StorageProvider } from "./r2";
import type { StorageDriverName, StorageProvider } from "./types";

const localProvider = new LocalDiskStorageProvider();
const r2Provider = new R2StorageProvider();

/**
 * Returns the configured default storage driver for new uploads.
 */
export function getActiveStorageDriver(): StorageDriverName {
  const raw = (process.env.STORAGE_DRIVER || "local").trim().toUpperCase();
  return raw === "R2" ? "R2" : "LOCAL";
}

/**
 * Returns a StorageProvider instance for the given driver (or active default).
 * Allows mixed LOCAL + R2 files to coexist seamlessly during migration.
 */
export function getStorageProvider(driver?: StorageDriverName): StorageProvider {
  const resolved = driver ?? getActiveStorageDriver();
  if (resolved === "R2") {
    return r2Provider;
  }
  return localProvider;
}

export type { PutObjectParams, PutObjectResult, StorageDriverName, StorageProvider, StoredStreamResult } from "./types";
