import type { Readable } from "stream";

export type StorageDriverName = "LOCAL" | "R2";

export interface PutObjectParams {
  storageKey: string;
  body: Buffer | Uint8Array;
  contentType: string;
}

export interface PutObjectResult {
  storageKey: string;
  sizeBytes: number;
}

export interface StoredStreamResult {
  stream: Readable;
  sizeBytes?: number;
}

export interface StorageProvider {
  readonly driver: StorageDriverName;
  put(params: PutObjectParams): Promise<PutObjectResult>;
  getStream(storageKey: string): Promise<StoredStreamResult>;
  delete(storageKey: string): Promise<void>;
}
