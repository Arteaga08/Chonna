import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  generateRawToken,
  hashRefreshToken,
  hmacIp,
} from "../../src/utils/crypto.js";

describe("encryptSecret / decryptSecret", () => {
  it("round-trips a secret", () => {
    expect(decryptSecret(encryptSecret("JBSWY3DPEHPK3PXP"))).toBe("JBSWY3DPEHPK3PXP");
  });

  it("uses a fresh IV each time and the iv:tag:cipher format", () => {
    const a = encryptSecret("same");
    const b = encryptSecret("same");
    expect(a).not.toBe(b);
    const [iv, tag, cipher] = a.split(":");
    expect(iv).toHaveLength(24);
    expect(tag).toHaveLength(32);
    expect(cipher?.length).toBeGreaterThan(0);
    expect(a).not.toContain("same");
  });

  it("rejects a tampered payload (GCM auth tag)", () => {
    const [iv, tag, cipher] = encryptSecret("secret-value").split(":") as [string, string, string];
    const flipped = (cipher[0] === "0" ? "1" : "0") + cipher.slice(1);
    expect(() => decryptSecret(`${iv}:${tag}:${flipped}`)).toThrow();
  });

  it("rejects a malformed payload", () => {
    expect(() => decryptSecret("not-a-payload")).toThrow(/inválido/);
  });
});

describe("refresh token helpers", () => {
  it("generates 64 hex chars of fresh randomness", () => {
    const a = generateRawToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(generateRawToken()).not.toBe(a);
  });

  it("hashes deterministically and never returns the raw token", () => {
    const raw = generateRawToken();
    expect(hashRefreshToken(raw)).toBe(hashRefreshToken(raw));
    expect(hashRefreshToken(raw)).not.toBe(raw);
    expect(hashRefreshToken(raw)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("hmacIp", () => {
  it("is deterministic, not the plain hash, and differs per IP", () => {
    expect(hmacIp("203.0.113.5")).toBe(hmacIp("203.0.113.5"));
    expect(hmacIp("203.0.113.5")).not.toBe(hmacIp("203.0.113.6"));
    expect(hmacIp("203.0.113.5")).toMatch(/^[0-9a-f]{64}$/);
  });
});
