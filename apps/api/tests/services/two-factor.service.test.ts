import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { User } from "../../src/models/user.model.js";
import {
  enableTwoFactor,
  ensureEnrollmentSecret,
  verifyTwoFactorCode,
} from "../../src/services/two-factor.service.js";
import { decryptSecret } from "../../src/utils/crypto.js";
import { createAdmin, createAdminWithTwoFactor } from "../helpers/users.js";
import { totpAtOffset, wrongCode } from "../helpers/totp.js";

async function storedTwoFactor(id: unknown) {
  const user = await User.findById(id).select("+twoFactor.secret");
  return user!.twoFactor;
}

describe("ensureEnrollmentSecret", () => {
  it("creates an encrypted pending secret with an otpauth URL and a QR", async () => {
    const admin = await createAdmin();
    const result = await ensureEnrollmentSecret(admin._id);

    expect(result.otpauthUrl).toMatch(/^otpauth:\/\/totp\/Chonna%20Estudio:/);
    expect(result.otpauthUrl).toContain(`secret=${result.secret}`);
    expect(result.qrCodeDataUrl.startsWith("data:image/png;base64,")).toBe(true);

    const stored = await storedTwoFactor(admin._id);
    expect(stored.enabled).toBe(false);
    expect(stored.pendingSince).toBeInstanceOf(Date);
    expect(stored.secret).not.toContain(result.secret);
    expect(decryptSecret(stored.secret!)).toBe(result.secret);
  });

  it("is idempotent inside the 15-minute window (a reload must not rotate the secret)", async () => {
    const admin = await createAdmin();
    const first = await ensureEnrollmentSecret(admin._id);
    const second = await ensureEnrollmentSecret(admin._id);
    expect(second.secret).toBe(first.secret);
  });

  it("generates a new secret once the pending one is older than 15 minutes", async () => {
    const admin = await createAdmin();
    const first = await ensureEnrollmentSecret(admin._id);
    await User.updateOne(
      { _id: admin._id },
      { $set: { "twoFactor.pendingSince": new Date(Date.now() - 16 * 60_000) } },
    );
    const second = await ensureEnrollmentSecret(admin._id);
    expect(second.secret).not.toBe(first.secret);
  });

  it("refuses to touch an account that already has 2FA", async () => {
    const { admin } = await createAdminWithTwoFactor();
    await expect(ensureEnrollmentSecret(admin._id)).rejects.toMatchObject({
      statusCode: 409,
      code: "TWO_FACTOR_ALREADY_ENABLED",
    });
  });
});

describe("enableTwoFactor", () => {
  it("rejects a wrong code and leaves 2FA off", async () => {
    const admin = await createAdmin();
    const { secret } = await ensureEnrollmentSecret(admin._id);
    await expect(enableTwoFactor(admin._id, wrongCode(secret))).rejects.toMatchObject({
      statusCode: 401,
      code: "TWO_FACTOR_INVALID_CODE",
    });
    expect((await storedTwoFactor(admin._id)).enabled).toBe(false);
  });

  it("enables 2FA with a valid code, clears pendingSince and audits", async () => {
    const admin = await createAdmin();
    const { secret } = await ensureEnrollmentSecret(admin._id);
    await enableTwoFactor(admin._id, totpAtOffset(secret));
    const stored = await storedTwoFactor(admin._id);
    expect(stored.enabled).toBe(true);
    expect(stored.pendingSince).toBeUndefined();
    expect(await AuditLog.countDocuments({ action: "TWO_FACTOR_ENABLED" })).toBe(1);
  });

  it("refuses a secret whose 15-minute enrollment window has expired", async () => {
    const admin = await createAdmin();
    const { secret } = await ensureEnrollmentSecret(admin._id);
    await User.updateOne(
      { _id: admin._id },
      { $set: { "twoFactor.pendingSince": new Date(Date.now() - 16 * 60_000) } },
    );
    await expect(enableTwoFactor(admin._id, totpAtOffset(secret))).rejects.toMatchObject({
      statusCode: 400,
    });
    expect((await storedTwoFactor(admin._id)).enabled).toBe(false);
  });

  it("fails without a pending secret and when already enabled", async () => {
    const admin = await createAdmin();
    await expect(enableTwoFactor(admin._id, "123456")).rejects.toMatchObject({ statusCode: 400 });
    const { admin: enabled, secret } = await createAdminWithTwoFactor();
    await expect(enableTwoFactor(enabled._id, totpAtOffset(secret))).rejects.toMatchObject({
      statusCode: 409,
      code: "TWO_FACTOR_ALREADY_ENABLED",
    });
  });
});

describe("verifyTwoFactorCode", () => {
  it("accepts a valid code and requires 2FA to be enabled", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret))).resolves.toBeUndefined();

    const plain = await createAdmin();
    await ensureEnrollmentSecret(plain._id);
    await expect(verifyTwoFactorCode(plain._id, "123456")).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("accepts the adjacent step (clock drift) but only once per step (anti-replay)", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const code = totpAtOffset(secret, 0);
    await verifyTwoFactorCode(admin._id, code);
    await expect(verifyTwoFactorCode(admin._id, code)).rejects.toMatchObject({
      statusCode: 401,
      code: "TWO_FACTOR_CODE_REUSED",
    });
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret, 1))).resolves.toBeUndefined();
  });

  it("never accepts an older step than the last one used", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    await verifyTwoFactorCode(admin._id, totpAtOffset(secret, 1));
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret, 0))).rejects.toMatchObject({
      code: "TWO_FACTOR_CODE_REUSED",
    });
  });

  it("a code spent on enrollment cannot be replayed at login", async () => {
    const admin = await createAdmin();
    const { secret } = await ensureEnrollmentSecret(admin._id);
    const code = totpAtOffset(secret);
    await enableTwoFactor(admin._id, code);
    await expect(verifyTwoFactorCode(admin._id, code)).rejects.toMatchObject({
      code: "TWO_FACTOR_CODE_REUSED",
    });
  });

  it("audits failed attempts without storing the code", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const bad = wrongCode(secret);
    await expect(verifyTwoFactorCode(admin._id, bad, { ip: "203.0.113.5" })).rejects.toThrow();
    const entry = await AuditLog.findOne({ action: "TWO_FACTOR_FAILED" }).lean();
    expect(entry?.actorId?.toString()).toBe(admin._id.toString());
    expect(JSON.stringify(entry)).not.toContain(bad);
  });
});

describe("lockout", () => {
  it("allows 5 wrong codes, locks on the 6th even with the correct code, and audits the lock once", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    for (let i = 0; i < 5; i += 1) {
      await expect(verifyTwoFactorCode(admin._id, wrongCode(secret))).rejects.toMatchObject({
        statusCode: 401,
        code: "TWO_FACTOR_INVALID_CODE",
      });
    }
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret))).rejects.toMatchObject({
      statusCode: 429,
      code: "TWO_FACTOR_LOCKED",
    });
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret))).rejects.toMatchObject({
      statusCode: 429,
    });
    expect(await AuditLog.countDocuments({ action: "TWO_FACTOR_LOCKED" })).toBe(1);
    expect((await storedTwoFactor(admin._id)).lockedUntil!.getTime()).toBeGreaterThan(
      Date.now() + 14 * 60_000,
    );
  });

  it("parallel guesses cannot slip past the limit", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () => verifyTwoFactorCode(admin._id, wrongCode(secret))),
    );
    const codes = results.map((r) =>
      r.status === "rejected" ? (r.reason as { code: string }).code : "OK",
    );
    expect(codes.filter((c) => c === "TWO_FACTOR_INVALID_CODE")).toHaveLength(5);
    expect(codes.filter((c) => c === "TWO_FACTOR_LOCKED")).toHaveLength(7);
  });

  it("unlocks after 15 minutes and a success resets the counter", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    for (let i = 0; i < 5; i += 1)
      await verifyTwoFactorCode(admin._id, wrongCode(secret)).catch(() => undefined);
    await verifyTwoFactorCode(admin._id, totpAtOffset(secret)).catch(() => undefined);

    await User.updateOne(
      { _id: admin._id },
      {
        $set: {
          "twoFactor.lockedUntil": new Date(Date.now() - 1000),
          "twoFactor.failureWindowStart": new Date(Date.now() - 16 * 60_000),
        },
      },
    );
    await expect(verifyTwoFactorCode(admin._id, totpAtOffset(secret))).resolves.toBeUndefined();
    const stored = await storedTwoFactor(admin._id);
    expect(stored.failedAttempts).toBeUndefined();
    expect(stored.lockedUntil).toBeUndefined();
  });

  it("a success clears earlier failures so they do not accumulate across logins", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    for (let i = 0; i < 4; i += 1)
      await verifyTwoFactorCode(admin._id, wrongCode(secret)).catch(() => undefined);
    await verifyTwoFactorCode(admin._id, totpAtOffset(secret));
    for (let i = 0; i < 5; i += 1) {
      await expect(verifyTwoFactorCode(admin._id, wrongCode(secret))).rejects.toMatchObject({
        statusCode: 401,
      });
    }
  });

  it("restarts the count when the failure window (15 min) has expired", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    for (let i = 0; i < 4; i += 1)
      await verifyTwoFactorCode(admin._id, wrongCode(secret)).catch(() => undefined);
    await User.updateOne(
      { _id: admin._id },
      { $set: { "twoFactor.failureWindowStart": new Date(Date.now() - 16 * 60_000) } },
    );
    await expect(verifyTwoFactorCode(admin._id, wrongCode(secret))).rejects.toMatchObject({
      statusCode: 401,
    });
    expect((await storedTwoFactor(admin._id)).failedAttempts).toBe(1);
  });
});
