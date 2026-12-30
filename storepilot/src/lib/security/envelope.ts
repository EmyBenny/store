import "server-only";
import crypto from "node:crypto";

/**
 * AES-256-GCM envelope encryption for merchant-owned payment credentials.
 * Requires SECRETS_ENCRYPTION_MASTER_KEY (32-byte base64 random string).
 * Never returns plaintext secrets to clients or logs them.
 */
function getMasterKey(): Buffer {
  const raw = process.env.SECRETS_ENCRYPTION_MASTER_KEY?.trim();
  if (!raw) {
    throw new Error("SECRETS_ENCRYPTION_MASTER_KEY is not configured on the server.");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("SECRETS_ENCRYPTION_MASTER_KEY must decode to exactly 32 bytes.");
  }
  return key;
}

export function isEncryptionConfigured(): boolean {
  const raw = process.env.SECRETS_ENCRYPTION_MASTER_KEY?.trim();
  if (!raw) return false;
  try {
    return Buffer.from(raw, "base64").length === 32;
  } catch {
    return false;
  }
}

export function encryptSecretValue(plaintext: string): {
  ciphertext: string;
  keyVersion: string;
} {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const version = process.env.SECRETS_ENCRYPTION_KEY_VERSION?.trim() || "v1";

  return {
    ciphertext: `${iv.toString("base64")}.${authTag.toString("base64")}.${encrypted.toString("base64")}`,
    keyVersion: version,
  };
}

export function decryptSecretValue(packed: string): string {
  const key = getMasterKey();
  const parts = packed.split(".");
  if (parts.length !== 3) {
    throw new Error("Corrupted encrypted secret payload.");
  }
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted secret components.");
  }
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}
