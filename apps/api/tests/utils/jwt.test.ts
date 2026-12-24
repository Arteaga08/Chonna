import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import {
  parseDurationToMs,
  signAccessToken,
  signPendingEnrollmentToken,
  signPendingTwoFactorToken,
  verifyAccessToken,
  verifyPendingEnrollmentToken,
  verifyPendingTwoFactorToken,
} from "../../src/utils/jwt.js";

const claims = { sub: "64b000000000000000000001", sessionVersion: 2 };

describe("access token", () => {
  it("round-trips its claims", () => {
    const token = signAccessToken({ ...claims, role: "admin" });
    const payload = verifyAccessToken(token);
    expect(payload.sub).toBe(claims.sub);
    expect(payload.role).toBe("admin");
    expect(payload.sessionVersion).toBe(2);
  });

  it("expires in about 15 minutes", () => {
    const { exp, iat } = verifyAccessToken(signAccessToken({ ...claims, role: "admin" }));
    expect((exp ?? 0) - (iat ?? 0)).toBe(15 * 60);
  });

  it("rejects pending tokens (purpose mismatch)", () => {
    expect(() => verifyAccessToken(signPendingTwoFactorToken(claims))).toThrow();
    expect(() => verifyAccessToken(signPendingEnrollmentToken(claims))).toThrow();
  });

  it("rejects a token signed with another secret or algorithm", () => {
    const wrongSecret = jwt.sign({ ...claims, role: "admin", purpose: "access" }, "x".repeat(48));
    expect(() => verifyAccessToken(wrongSecret)).toThrow();
    const none = jwt.sign({ ...claims, role: "admin", purpose: "access" }, env.jwtSecret, {
      algorithm: "HS512",
    });
    expect(() => verifyAccessToken(none)).toThrow();
  });
});

describe("pending tokens", () => {
  it("login-2FA and enrollment tokens are not interchangeable", () => {
    const login = signPendingTwoFactorToken(claims);
    const setup = signPendingEnrollmentToken(claims);
    expect(verifyPendingTwoFactorToken(login).sub).toBe(claims.sub);
    expect(verifyPendingEnrollmentToken(setup).sub).toBe(claims.sub);
    expect(() => verifyPendingEnrollmentToken(login)).toThrow();
    expect(() => verifyPendingTwoFactorToken(setup)).toThrow();
  });

  it("lives 5 minutes", () => {
    const { exp, iat } = verifyPendingTwoFactorToken(signPendingTwoFactorToken(claims));
    expect((exp ?? 0) - (iat ?? 0)).toBe(5 * 60);
  });

  it("an access token is not accepted as a pending token", () => {
    const access = signAccessToken({ ...claims, role: "admin" });
    expect(() => verifyPendingTwoFactorToken(access)).toThrow();
    expect(() => verifyPendingEnrollmentToken(access)).toThrow();
  });
});

describe("parseDurationToMs", () => {
  it("parses units and falls back on garbage", () => {
    expect(parseDurationToMs("15m", 1)).toBe(900_000);
    expect(parseDurationToMs("30s", 1)).toBe(30_000);
    expect(parseDurationToMs("2h", 1)).toBe(7_200_000);
    expect(parseDurationToMs("7d", 1)).toBe(604_800_000);
    expect(parseDurationToMs("nope", 42)).toBe(42);
  });
});
