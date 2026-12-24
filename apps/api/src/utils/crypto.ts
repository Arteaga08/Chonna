import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "../config/env.js";

/**
 * AES-256-GCM at-rest encryption for secrets that must never sit in plain text in the DB
 * (the TOTP secret), plus token hashing helpers.
 *
 * BACKEND_SECURITY §2: key derived from ENCRYPTION_KEY via sha256 (never hard-coded), random
 * 12-byte IV on every encryption, output format `ivHex:authTagHex:cipherHex`.
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const RAW_TOKEN_LENGTH_BYTES = 32;

function deriveKey(): Buffer {
  return createHash("sha256").update(env.encryptionKey).digest();
}

function encryptSecret(plain: string): string {
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, deriveKey(), iv);
  const cipherText = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${cipherText.toString("hex")}`;
}

function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Formato de payload cifrado inválido");
  }
  const [ivHex, authTagHex, cipherHex] = parts as [string, string, string];
  const decipher = createDecipheriv(ALGORITHM, deriveKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const plain = Buffer.concat([decipher.update(Buffer.from(cipherHex, "hex")), decipher.final()]);
  return plain.toString("utf8");
}

/** Opaque random token (refresh tokens). */
function generateRawToken(): string {
  return randomBytes(RAW_TOKEN_LENGTH_BYTES).toString("hex");
}

/**
 * Refresh tokens are stored as an HMAC keyed with JWT_REFRESH_SECRET: a DB leak alone yields
 * nothing usable, and the token is high-entropy so no slow hash is needed.
 */
function hashRefreshToken(raw: string): string {
  return createHmac("sha256", env.jwtRefreshSecret).update(raw).digest("hex");
}

/** HMAC (not a bare sha256): without the key the IP cannot be recovered by brute-forcing IPv4. */
function hmacIp(ip: string): string {
  return createHmac("sha256", env.auditIpHmacKey).update(ip).digest("hex");
}

export { decryptSecret, encryptSecret, generateRawToken, hashRefreshToken, hmacIp };
