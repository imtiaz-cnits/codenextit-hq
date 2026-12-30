import crypto from "crypto";

const LEGACY_CBC_ALGORITHM = "aes-256-cbc";
const GCM_ALGORITHM = "aes-256-gcm";
const GCM_PREFIX = "v2";

function getEncryptionKey(): Buffer {
  const rawKey = process.env.VAULT_ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error("Missing VAULT_ENCRYPTION_KEY environment variable. Vault operations are disabled.");
  }
  // Standardize the key length to 32 bytes using SHA-256 hash of the configured key.
  return crypto.createHash("sha256").update(rawKey).digest();
}

/**
 * Encrypts a plain-text password using authenticated AES-256-GCM.
 * Returns `v2:<ivHex>:<authTagHex>:<ciphertextHex>`.
 */
export function encryptPassword(text: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(GCM_ALGORITHM, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag();
  return `${GCM_PREFIX}:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypts either:
 * - New authenticated AES-256-GCM format: `v2:<ivHex>:<authTagHex>:<ciphertextHex>`
 * - Legacy AES-256-CBC format (preserved verbatim for migrated credentials): `<ivHex>:<ciphertextHex>`
 */
export function decryptPassword(encryptedText: string): string {
  const key = getEncryptionKey();
  const parts = encryptedText.split(":");

  if (parts[0] === GCM_PREFIX) {
    const ivHex = parts[1];
    const authTagHex = parts[2];
    const ciphertextHex = parts[3];
    if (!ivHex || !authTagHex || ciphertextHex === undefined) {
      throw new Error("Invalid v2 encrypted text format.");
    }
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv(GCM_ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(ciphertextHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  }

  const ivHex = parts[0];
  const encrypted = parts[1];
  if (!ivHex || !encrypted) {
    throw new Error("Invalid encrypted text format.");
  }
  const iv = Buffer.from(ivHex, "hex");
  const decipher = crypto.createDecipheriv(LEGACY_CBC_ALGORITHM, key, iv);
  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}
