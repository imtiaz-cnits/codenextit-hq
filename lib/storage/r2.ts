import type { PutObjectParams, PutObjectResult, StorageProvider, StoredStreamResult } from "./types";

interface R2Config {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string;
}

function getR2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

  if (!bucketName || !accessKeyId || !secretAccessKey || !endpoint) {
    throw new Error(
      "Cloudflare R2 storage is selected (STORAGE_DRIVER=r2) but R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_ACCOUNT_ID/R2_ENDPOINT are not fully configured."
    );
  }

  return { accountId, bucketName, accessKeyId, secretAccessKey, endpoint };
}

/**
 * Cloudflare R2 / S3-compatible StorageProvider adapter stub.
 * Install `@aws-sdk/client-s3` when activating `STORAGE_DRIVER=r2` to wire
 * PutObjectCommand, GetObjectCommand, and DeleteObjectCommand against `getR2Config()`.
 */
export class R2StorageProvider implements StorageProvider {
  readonly driver = "R2" as const;

  async put(_params: PutObjectParams): Promise<PutObjectResult> {
    getR2Config();
    throw new Error("R2StorageProvider.put is not yet activated. Install @aws-sdk/client-s3 and enable R2 transport.");
  }

  async getStream(_storageKey: string): Promise<StoredStreamResult> {
    getR2Config();
    throw new Error("R2StorageProvider.getStream is not yet activated. Install @aws-sdk/client-s3 and enable R2 transport.");
  }

  async delete(_storageKey: string): Promise<void> {
    getR2Config();
    throw new Error("R2StorageProvider.delete is not yet activated. Install @aws-sdk/client-s3 and enable R2 transport.");
  }
}
