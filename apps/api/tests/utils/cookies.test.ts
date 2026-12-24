import type { Response } from "express";
import { describe, expect, it, vi } from "vitest";
import {
  ACCESS_COOKIE_NAME,
  PENDING_TWO_FACTOR_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  clearPendingTwoFactorCookie,
  setAuthCookies,
  setPendingTwoFactorCookie,
} from "../../src/utils/cookies.js";

function fakeRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

describe("auth cookies", () => {
  it("sets HttpOnly + SameSite=strict cookies with the right paths and lifetimes", () => {
    const res = fakeRes();
    setAuthCookies(res, { accessToken: "a", refreshToken: "r" });

    const [accessName, accessValue, accessOpts] = res.cookie.mock.calls[0]!;
    expect(accessName).toBe(ACCESS_COOKIE_NAME);
    expect(accessValue).toBe("a");
    expect(accessOpts).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 15 * 60 * 1000,
    });

    const [refreshName, , refreshOpts] = res.cookie.mock.calls[1]!;
    expect(refreshName).toBe(REFRESH_COOKIE_NAME);
    expect(refreshOpts).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/api/v1/auth",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  });

  it("scopes the pending token to /api/v1/auth for 5 minutes", () => {
    const res = fakeRes();
    setPendingTwoFactorCookie(res, "p");
    const [name, , opts] = res.cookie.mock.calls[0]!;
    expect(name).toBe(PENDING_TWO_FACTOR_COOKIE_NAME);
    expect(opts).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/api/v1/auth",
      maxAge: 5 * 60 * 1000,
    });
  });

  it("clears with the same path and flags it was set with", () => {
    const res = fakeRes();
    clearAuthCookies(res);
    const paths = res.clearCookie.mock.calls.map(([name, opts]) => [name, opts.path]);
    expect(paths).toEqual([
      [ACCESS_COOKIE_NAME, "/"],
      [REFRESH_COOKIE_NAME, "/api/v1/auth"],
      [PENDING_TWO_FACTOR_COOKIE_NAME, "/api/v1/auth"],
    ]);
    for (const [, opts] of res.clearCookie.mock.calls) {
      expect(opts).toMatchObject({ httpOnly: true, sameSite: "strict" });
    }
    const res2 = fakeRes();
    clearPendingTwoFactorCookie(res2);
    expect(res2.clearCookie).toHaveBeenCalledTimes(1);
  });
});
