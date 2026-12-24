import type { PublicUser } from "@chonna/shared";
import { describe, expect, it } from "vitest";
import { resolveSession } from "./session";

const user: PublicUser = {
  id: "1",
  email: "ana@chonna.mx",
  firstName: "Ana",
  paternalLastName: "López",
  maternalLastName: "Ruiz",
  role: "admin",
};

describe("resolveSession", () => {
  it("returns the user when /auth/me succeeds", () => {
    expect(resolveSession({ ok: true, data: { user }, meta: undefined })).toEqual(user);
  });

  it("returns null for any failure, so the guard sends the visitor to the login", () => {
    for (const status of [0, 401, 403, 500]) {
      expect(
        resolveSession({
          ok: false,
          status,
          code: undefined,
          errors: undefined,
          message: undefined,
        }),
      ).toBeNull();
    }
  });

  it("returns null when the body is not a user (never trusts the shape blindly)", () => {
    expect(resolveSession({ ok: true, data: {} as never, meta: undefined })).toBeNull();
  });

  it("rejects a role other than admin", () => {
    expect(
      resolveSession({
        ok: true,
        data: { user: { ...user, role: "guest" as never } },
        meta: undefined,
      }),
    ).toBeNull();
  });
});
