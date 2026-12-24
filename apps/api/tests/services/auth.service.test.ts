import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import {
  beginTwoFactorEnrollment,
  completeTwoFactorEnrollment,
  completeTwoFactorLogin,
  getCurrentUser,
  login,
  logout,
  logoutAll,
  refreshSession,
} from "../../src/services/auth.service.js";
import { issueSession } from "../../src/services/session.service.js";
import { decryptSecret } from "../../src/utils/crypto.js";
import {
  verifyAccessToken,
  verifyPendingEnrollmentToken,
  verifyPendingTwoFactorToken,
} from "../../src/utils/jwt.js";
import { totpAtOffset, wrongCode } from "../helpers/totp.js";
import { TEST_PASSWORD, createAdmin, createAdminWithTwoFactor } from "../helpers/users.js";

const meta = { ip: "203.0.113.5", userAgent: "vitest" };

describe("login", () => {
  it("answers the same generic 401 for an unknown email and a wrong password", async () => {
    const admin = await createAdmin();
    const unknown = await login({ email: "nadie@chonna.mx", password: TEST_PASSWORD }, meta).catch(
      (e) => e,
    );
    const wrong = await login({ email: admin.email, password: "incorrecta" }, meta).catch((e) => e);

    for (const error of [unknown, wrong]) {
      expect(error).toMatchObject({
        statusCode: 401,
        code: "INVALID_CREDENTIALS",
        message: "Correo o contraseña incorrectos",
      });
    }
  });

  it("audits failed logins (without the email) and links the actor only when the account exists", async () => {
    const admin = await createAdmin();
    await login({ email: "nadie@chonna.mx", password: "x" }, meta).catch(() => undefined);
    await login({ email: admin.email, password: "incorrecta" }, meta).catch(() => undefined);

    const entries = await AuditLog.find({ action: "LOGIN_FAILED" }).sort({ createdAt: 1 }).lean();
    expect(entries).toHaveLength(2);
    expect(entries[0]?.actorId).toBeUndefined();
    expect(entries[1]?.actorId?.toString()).toBe(admin._id.toString());
    const dump = JSON.stringify(entries);
    expect(dump).not.toContain("nadie@chonna.mx");
    expect(dump).not.toContain(admin.email);
    expect(dump).not.toContain("203.0.113.5");
  });

  it("never issues a session without 2FA: an admin without it gets an enrollment token", async () => {
    const admin = await createAdmin();
    const result = await login({ email: admin.email, password: TEST_PASSWORD }, meta);
    expect(result.outcome).toBe("twoFactorSetupRequired");
    if (result.outcome !== "twoFactorSetupRequired") return;
    expect(verifyPendingEnrollmentToken(result.pendingToken).sub).toBe(admin._id.toString());
    expect(() => verifyPendingTwoFactorToken(result.pendingToken)).toThrow();
    expect(await Session.countDocuments()).toBe(0);
  });

  it("asks for the code when 2FA is active and still issues no session", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const result = await login({ email: admin.email, password: TEST_PASSWORD }, meta);
    expect(result.outcome).toBe("twoFactorRequired");
    if (result.outcome !== "twoFactorRequired") return;
    expect(verifyPendingTwoFactorToken(result.pendingToken).sessionVersion).toBe(0);
    expect(() => verifyPendingEnrollmentToken(result.pendingToken)).toThrow();
    expect(await Session.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: "LOGIN_SUCCEEDED" })).toBe(0);
  });
});

describe("completeTwoFactorLogin", () => {
  it("issues access + refresh with a valid code and audits the success", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const result = await completeTwoFactorLogin(
      admin._id.toString(),
      0,
      totpAtOffset(secret),
      meta,
    );

    expect(verifyAccessToken(result.session.accessToken).sub).toBe(admin._id.toString());
    expect(result.session.refreshToken).toMatch(/^[0-9a-f]{64}$/);
    expect(result.user).toEqual({
      id: admin._id.toString(),
      email: admin.email,
      firstName: "Ana",
      paternalLastName: "López",
      maternalLastName: "Ruiz",
      role: "admin",
    });
    expect(await Session.countDocuments({ userId: admin._id })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "LOGIN_SUCCEEDED" })).toBe(1);
  });

  it("rejects a wrong code without creating a session", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    await expect(
      completeTwoFactorLogin(admin._id.toString(), 0, wrongCode(secret), meta),
    ).rejects.toMatchObject({ statusCode: 401, code: "TWO_FACTOR_INVALID_CODE" });
    expect(await Session.countDocuments()).toBe(0);
  });

  it("rejects a pending token whose sessionVersion is stale", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    await User.updateOne({ _id: admin._id }, { $inc: { sessionVersion: 1 } });
    await expect(
      completeTwoFactorLogin(admin._id.toString(), 0, totpAtOffset(secret), meta),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects when the account no longer has 2FA (e.g. reset between steps)", async () => {
    const admin = await createAdmin();
    await expect(
      completeTwoFactorLogin(admin._id.toString(), 0, "123456", meta),
    ).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("rejects an unknown user", async () => {
    await expect(
      completeTwoFactorLogin("64b000000000000000000001", 0, "123456", meta),
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("two-factor enrollment", () => {
  it("begin returns the QR and the manual key; complete enables 2FA and logs in", async () => {
    const admin = await createAdmin();
    const enrollment = await beginTwoFactorEnrollment(admin._id.toString(), 0);
    expect(enrollment.qrCodeDataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(enrollment.otpauthUrl).toContain("otpauth://totp/");

    const result = await completeTwoFactorEnrollment(
      admin._id.toString(),
      0,
      totpAtOffset(enrollment.manualEntryKey),
      meta,
    );
    expect(verifyAccessToken(result.session.accessToken).sub).toBe(admin._id.toString());

    const stored = await User.findById(admin._id).select("+twoFactor.secret");
    expect(stored?.twoFactor.enabled).toBe(true);
    expect(decryptSecret(stored!.twoFactor.secret!)).toBe(enrollment.manualEntryKey);
    const actions = (await AuditLog.find().lean()).map((e) => e.action).sort();
    expect(actions).toEqual(["LOGIN_SUCCEEDED", "TWO_FACTOR_ENABLED"]);
  });

  it("a wrong code does not enable 2FA nor issue a session", async () => {
    const admin = await createAdmin();
    const enrollment = await beginTwoFactorEnrollment(admin._id.toString(), 0);
    await expect(
      completeTwoFactorEnrollment(
        admin._id.toString(),
        0,
        wrongCode(enrollment.manualEntryKey),
        meta,
      ),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect((await User.findById(admin._id))?.twoFactor.enabled).toBe(false);
    expect(await Session.countDocuments()).toBe(0);
  });

  it("refuses enrollment on an account that already has 2FA (cannot replace the secret)", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    await expect(beginTwoFactorEnrollment(admin._id.toString(), 0)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      completeTwoFactorEnrollment(admin._id.toString(), 0, totpAtOffset(secret), meta),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects a stale sessionVersion in both steps", async () => {
    const admin = await createAdmin();
    await User.updateOne({ _id: admin._id }, { $inc: { sessionVersion: 1 } });
    await expect(beginTwoFactorEnrollment(admin._id.toString(), 0)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(
      completeTwoFactorEnrollment(admin._id.toString(), 0, "123456", meta),
    ).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});

describe("refreshSession", () => {
  it("rotates the refresh token and returns a fresh access token", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const issued = await issueSession(admin._id, admin.sessionVersion);
    const result = await refreshSession(issued.rawToken, meta);
    expect(result.refreshToken).not.toBe(issued.rawToken);
    expect(verifyAccessToken(result.accessToken).sub).toBe(admin._id.toString());
  });

  it("does not keep a session alive for an account without 2FA", async () => {
    const admin = await createAdmin();
    const issued = await issueSession(admin._id, admin.sessionVersion);
    await expect(refreshSession(issued.rawToken, meta)).rejects.toMatchObject({ statusCode: 401 });
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
  });

  it("refuses a session that outlived a mass revocation (logout-all raced the rotation)", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const issued = await issueSession(admin._id, admin.sessionVersion);
    // What logout-all does to the user, but the session itself is missed (it did not exist yet when
    // the updateMany ran): the version moved on while the refresh token stayed live.
    await User.updateOne({ _id: admin._id }, { $inc: { sessionVersion: 1 } });
    await expect(refreshSession(issued.rawToken, meta)).rejects.toMatchObject({ statusCode: 401 });
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
  });

  it("logout-all racing a refresh never leaves a usable refresh token", async () => {
    for (let round = 0; round < 15; round += 1) {
      const { admin } = await createAdminWithTwoFactor();
      const issued = await issueSession(admin._id, admin.sessionVersion);
      const [refreshed] = await Promise.allSettled([
        refreshSession(issued.rawToken, meta),
        logoutAll(admin._id, meta),
      ]);
      if (refreshed.status === "fulfilled") {
        await expect(refreshSession(refreshed.value.refreshToken, meta)).rejects.toMatchObject({
          statusCode: 401,
        });
      }
      expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
    }
  });

  it("rejects a reused (already rotated) token", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const issued = await issueSession(admin._id, admin.sessionVersion);
    await refreshSession(issued.rawToken, meta);
    await expect(refreshSession(issued.rawToken, meta)).rejects.toMatchObject({ statusCode: 401 });
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
  });
});

describe("logout / logoutAll / me", () => {
  it("logout revokes the session and audits; an unknown token is a silent no-op", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const issued = await issueSession(admin._id, admin.sessionVersion);
    await logout(issued.rawToken, meta);
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
    expect(await AuditLog.countDocuments({ action: "LOGOUT" })).toBe(1);
    await expect(logout(undefined, meta)).resolves.toBeUndefined();
    await expect(logout("a".repeat(64), meta)).resolves.toBeUndefined();
    expect(await AuditLog.countDocuments({ action: "LOGOUT" })).toBe(1);
  });

  it("logoutAll kills every session, bumps sessionVersion and audits", async () => {
    const { admin } = await createAdminWithTwoFactor();
    await issueSession(admin._id, admin.sessionVersion);
    await issueSession(admin._id, admin.sessionVersion);
    await logoutAll(admin._id.toString(), meta);
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
    expect((await User.findById(admin._id))?.sessionVersion).toBe(1);
    expect(await AuditLog.countDocuments({ action: "LOGOUT_ALL" })).toBe(1);
  });

  it("getCurrentUser returns the public user only", async () => {
    const admin = await createAdmin();
    const user = await getCurrentUser(admin._id.toString());
    expect(Object.keys(user).sort()).toEqual([
      "email",
      "firstName",
      "id",
      "maternalLastName",
      "paternalLastName",
      "role",
    ]);
    await expect(getCurrentUser("64b000000000000000000001")).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});
