import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/lib/client/api";
import {
  describeStepFailure,
  initialLoginState,
  loginReducer,
  shouldAttemptResume,
} from "./login-machine";

function failure(partial: Partial<ApiFailure>): ApiFailure {
  return {
    ok: false,
    status: 400,
    code: undefined,
    errors: undefined,
    message: undefined,
    ...partial,
  };
}

describe("loginReducer", () => {
  it("starts at the credentials step", () => {
    expect(initialLoginState).toEqual({ step: "credentials", notice: undefined });
  });

  it("goes to the code step for accounts with 2FA and to enrollment for the rest", () => {
    expect(
      loginReducer(initialLoginState, { type: "login-succeeded", next: "twoFactor" }).step,
    ).toBe("twoFactor");
    expect(
      loginReducer(initialLoginState, { type: "login-succeeded", next: "twoFactorSetup" }).step,
    ).toBe("enroll");
  });

  it("restarts with a notice", () => {
    const state = loginReducer(
      { step: "twoFactor", notice: undefined },
      { type: "restart", notice: "Vuelve a empezar" },
    );
    expect(state).toEqual({ step: "credentials", notice: "Vuelve a empezar" });
  });

  it("clears the notice when moving forward", () => {
    const state = loginReducer(
      { step: "credentials", notice: "x" },
      { type: "login-succeeded", next: "twoFactor" },
    );
    expect(state.notice).toBeUndefined();
  });
});

describe("describeStepFailure", () => {
  it("restarts the flow when the pending login is gone", () => {
    const result = describeStepFailure(failure({ status: 401, code: "PENDING_LOGIN_MISSING" }));
    expect(result.restart).toBe(true);
    expect(result.formError).toMatch(/vuelve a empezar/i);
  });

  it("keeps the person on the code step for a wrong, reused or locked code", () => {
    for (const code of [
      "TWO_FACTOR_INVALID_CODE",
      "TWO_FACTOR_CODE_REUSED",
      "TWO_FACTOR_LOCKED",
    ] as const) {
      const result = describeStepFailure(failure({ status: 401, code }));
      expect(result.restart, code).toBe(false);
      expect(result.formError, code).toBeTruthy();
    }
  });

  it("maps rate limits and wrong credentials to plain language", () => {
    expect(describeStepFailure(failure({ status: 429, code: "RATE_LIMITED" })).formError).toMatch(
      /espera/i,
    );
    expect(
      describeStepFailure(failure({ status: 401, code: "INVALID_CREDENTIALS" })).formError,
    ).toMatch(/correo|contraseña/i);
  });

  it("puts a field-level validation error on its field", () => {
    const result = describeStepFailure(
      failure({
        status: 400,
        code: "VALIDATION_FAILED",
        errors: { code: "El código debe tener 6 dígitos" },
      }),
    );
    expect(result.fieldErrors).toEqual({ code: "El código debe tener 6 dígitos" });
  });

  it("never shows a raw server message on a 5xx", () => {
    expect(
      describeStepFailure(failure({ status: 500, message: "MongoServerError boom" })).formError,
    ).not.toMatch(/Mongo/);
  });
});

describe("shouldAttemptResume", () => {
  it("tries once, and never when the marker is already set (breaks refresh loops)", () => {
    expect(shouldAttemptResume(null)).toBe(true);
    expect(shouldAttemptResume("1")).toBe(false);
  });
});
