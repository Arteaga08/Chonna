import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import { signPendingEnrollmentToken } from "../../src/utils/jwt.js";
import { serveAppForFile } from "../helpers/serve-app.js";
import { totpAtOffset, wrongCode } from "../helpers/totp.js";
import { TEST_PASSWORD, createAdmin, createAdminWithTwoFactor } from "../helpers/users.js";

let url: string;
beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

const API = "/api/v1/auth";

function cookieHeader(res: request.Response, name: string): string | undefined {
  const all = (res.headers["set-cookie"] ?? []) as unknown as string[];
  return all.find((c) => c.startsWith(`${name}=`));
}

function cookieValue(res: request.Response, name: string): string {
  const header = cookieHeader(res, name);
  if (!header) throw new Error(`cookie ${name} not set`);
  return header.split(";")[0]!.split("=")[1]!;
}

async function enrolledAdmin() {
  const admin = await createAdmin();
  const agent = request.agent(url);
  await agent
    .post(`${API}/login`)
    .send({ email: admin.email, password: TEST_PASSWORD })
    .expect(200);
  const begin = await agent.post(`${API}/2fa/enroll/begin`).expect(200);
  const secret = begin.body.data.manualEntryKey as string;
  const complete = await agent
    .post(`${API}/2fa/enroll/complete`)
    .send({ code: totpAtOffset(secret) });
  return { admin, agent, secret, complete };
}

describe("forced enrollment flow", () => {
  it("login -> enroll begin -> enroll complete -> me -> refresh -> logout", async () => {
    const admin = await createAdmin();
    const agent = request.agent(url);

    const login = await agent
      .post(`${API}/login`)
      .send({ email: admin.email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data).toEqual({ next: "twoFactorSetup" });
    expect(cookieHeader(login, "access_token")).toBeUndefined();
    expect(cookieHeader(login, "refresh_token")).toBeUndefined();
    const pending = cookieHeader(login, "pending_2fa_token")!;
    expect(pending).toMatch(/HttpOnly/i);
    expect(pending).toMatch(/SameSite=Strict/i);
    expect(pending).toMatch(/Path=\/api\/v1\/auth/);
    expect((await agent.get(`${API}/me`)).status).toBe(401);

    const begin = await agent.post(`${API}/2fa/enroll/begin`);
    expect(begin.status).toBe(200);
    expect(begin.body.data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(begin.body.data.otpauthUrl).toContain("otpauth://totp/");

    const complete = await agent
      .post(`${API}/2fa/enroll/complete`)
      .send({ code: totpAtOffset(begin.body.data.manualEntryKey) });
    expect(complete.status).toBe(200);
    expect(complete.body.data.user.email).toBe(admin.email);
    const access = cookieHeader(complete, "access_token")!;
    const refresh = cookieHeader(complete, "refresh_token")!;
    expect(access).toMatch(/HttpOnly/i);
    expect(access).toMatch(/SameSite=Strict/i);
    expect(access).toMatch(/Path=\//);
    expect(refresh).toMatch(/HttpOnly/i);
    expect(refresh).toMatch(/SameSite=Strict/i);
    expect(refresh).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookieHeader(complete, "pending_2fa_token")).toMatch(/Expires=Thu, 01 Jan 1970/);

    const me = await agent.get(`${API}/me`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.id).toBe(admin._id.toString());
    expect(JSON.stringify(me.body)).not.toMatch(/password|\$2b\$|secret/i);

    const refreshed = await agent.post(`${API}/refresh`);
    expect(refreshed.status).toBe(200);
    expect(cookieValue(refreshed, "refresh_token")).not.toBe(
      cookieValue(complete, "refresh_token"),
    );
    expect((await agent.get(`${API}/me`)).status).toBe(200);

    const logout = await agent.post(`${API}/logout`);
    expect(logout.status).toBe(200);
    expect((await agent.get(`${API}/me`)).status).toBe(401);
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
  });

  it("a wrong enrollment code keeps the account without 2FA and without a session", async () => {
    const admin = await createAdmin();
    const agent = request.agent(url);
    await agent.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    const begin = await agent.post(`${API}/2fa/enroll/begin`);
    const wrong = await agent
      .post(`${API}/2fa/enroll/complete`)
      .send({ code: wrongCode(begin.body.data.manualEntryKey) });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe("TWO_FACTOR_INVALID_CODE");
    expect((await User.findById(admin._id))?.twoFactor.enabled).toBe(false);
    expect((await agent.get(`${API}/me`)).status).toBe(401);
  });
});

describe("login with 2FA active", () => {
  it("password then code", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const agent = request.agent(url);
    const login = await agent
      .post(`${API}/login`)
      .send({ email: admin.email, password: TEST_PASSWORD });
    expect(login.body.data).toEqual({ next: "twoFactor" });
    expect((await agent.get(`${API}/me`)).status).toBe(401);

    const bad = await agent.post(`${API}/2fa/verify`).send({ code: wrongCode(secret) });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe("TWO_FACTOR_INVALID_CODE");

    const ok = await agent.post(`${API}/2fa/verify`).send({ code: totpAtOffset(secret) });
    expect(ok.status).toBe(200);
    expect(cookieHeader(ok, "access_token")).toBeDefined();
    expect((await agent.get(`${API}/me`)).status).toBe(200);
  });

  it("a replayed code is refused", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const code = totpAtOffset(secret);
    const first = request.agent(url);
    await first.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    expect((await first.post(`${API}/2fa/verify`).send({ code })).status).toBe(200);

    const second = request.agent(url);
    await second.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    const replay = await second.post(`${API}/2fa/verify`).send({ code });
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe("TWO_FACTOR_CODE_REUSED");
  });

  it("locks after 5 wrong codes even if the 6th is right", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const agent = request.agent(url);
    await agent.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    for (let i = 0; i < 5; i += 1) {
      expect((await agent.post(`${API}/2fa/verify`).send({ code: wrongCode(secret) })).status).toBe(
        401,
      );
    }
    const locked = await agent.post(`${API}/2fa/verify`).send({ code: totpAtOffset(secret) });
    expect(locked.status).toBe(429);
    expect(locked.body.code).toBe("TWO_FACTOR_LOCKED");
  });
});

describe("pending token purposes", () => {
  it("the enrollment token cannot answer a 2FA challenge, and vice versa", async () => {
    const { admin, secret } = await createAdminWithTwoFactor();
    const setupToken = signPendingEnrollmentToken({ sub: admin._id.toString(), sessionVersion: 0 });
    const asLogin = await request(url)
      .post(`${API}/2fa/verify`)
      .set("Cookie", `pending_2fa_token=${setupToken}`)
      .send({ code: totpAtOffset(secret) });
    expect(asLogin.status).toBe(401);
    expect(asLogin.body.code).toBe("PENDING_LOGIN_MISSING");

    const agent = request.agent(url);
    await agent.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    const asEnroll = await agent.post(`${API}/2fa/enroll/begin`);
    expect(asEnroll.status).toBe(401);
    expect(asEnroll.body.code).toBe("PENDING_LOGIN_MISSING");
    expect((await User.findById(admin._id))?.twoFactor.enabled).toBe(true);
  });

  it("answers 401 when there is no pending cookie or it is garbage", async () => {
    for (const path of ["2fa/verify", "2fa/enroll/begin", "2fa/enroll/complete"]) {
      const none = await request(url).post(`${API}/${path}`).send({ code: "123456" });
      expect(none.status).toBe(401);
      expect(none.body.code).toBe("PENDING_LOGIN_MISSING");
      const garbage = await request(url)
        .post(`${API}/${path}`)
        .set("Cookie", "pending_2fa_token=garbage")
        .send({ code: "123456" });
      expect(garbage.status).toBe(401);
      expect(garbage.body.code).toBe("PENDING_LOGIN_MISSING");
    }
  });
});

describe("caching", () => {
  it("marks every auth response as no-store (QR, secret and user data must not be cached)", async () => {
    const admin = await createAdmin();
    const agent = request.agent(url);
    const login = await agent
      .post(`${API}/login`)
      .send({ email: admin.email, password: TEST_PASSWORD });
    const begin = await agent.post(`${API}/2fa/enroll/begin`);
    const me = await request(url).get(`${API}/me`);
    for (const res of [login, begin, me]) {
      expect(res.headers["cache-control"]).toBe("no-store");
    }
  });
});

describe("credentials and validation", () => {
  it("returns the same generic error for a wrong password and an unknown email", async () => {
    const admin = await createAdmin();
    const wrong = await request(url)
      .post(`${API}/login`)
      .send({ email: admin.email, password: "incorrecta" });
    const unknown = await request(url)
      .post(`${API}/login`)
      .send({ email: "nadie@chonna.mx", password: "x" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.message).toBe("Correo o contraseña incorrectos");
    expect(wrong.headers["set-cookie"]).toBeUndefined();
  });

  it("answers 400 with Spanish per-field errors for a missing or malformed body", async () => {
    const empty = await request(url).post(`${API}/login`);
    expect(empty.status).toBe(400);
    expect(empty.body.code).toBe("VALIDATION_FAILED");
    expect(empty.body.errors).toEqual({
      email: "El correo es obligatorio",
      password: "La contraseña es obligatoria",
    });
    const bad = await request(url).post(`${API}/login`).send({ email: "nope", password: "x" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.email).toBe("Ese correo no parece válido");
  });

  it("rejects a malformed 2FA code with a Spanish message once a pending login exists", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const agent = request.agent(url);
    await agent.post(`${API}/login`).send({ email: admin.email, password: TEST_PASSWORD });
    const code = await agent.post(`${API}/2fa/verify`).send({ code: "12" });
    expect(code.status).toBe(400);
    expect(code.body.errors.code).toBe("El código debe tener 6 dígitos");
  });

  it("rejects NoSQL operators smuggled in the login body", async () => {
    await createAdmin();
    const response = await request(url)
      .post(`${API}/login`)
      .send({ email: { $gt: "" }, password: { $gt: "" } });
    expect(response.status).toBe(400);
  });
});

describe("sessions", () => {
  it("rejects /me, /logout-all and /refresh without cookies", async () => {
    expect((await request(url).get(`${API}/me`)).status).toBe(401);
    expect((await request(url).post(`${API}/logout-all`)).status).toBe(401);
    expect((await request(url).post(`${API}/refresh`)).status).toBe(401);
  });

  it("logout-all kills the access token that is still live and every refresh token", async () => {
    const { admin, agent, complete } = await enrolledAdmin();
    const access = cookieValue(complete, "access_token");

    expect((await agent.post(`${API}/logout-all`)).status).toBe(200);

    const stale = await request(url).get(`${API}/me`).set("Cookie", `access_token=${access}`);
    expect(stale.status).toBe(401);
    expect(stale.body.code).toBe("SESSION_EXPIRED");
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
    expect((await User.findById(admin._id))?.sessionVersion).toBe(1);
  });

  it("reusing an already rotated refresh token is refused and revokes the family", async () => {
    const { admin, complete } = await enrolledAdmin();
    const oldRefresh = cookieValue(complete, "refresh_token");

    const rotated = await request(url)
      .post(`${API}/refresh`)
      .set("Cookie", `refresh_token=${oldRefresh}`);
    expect(rotated.status).toBe(200);
    const newRefresh = cookieValue(rotated, "refresh_token");

    const replay = await request(url)
      .post(`${API}/refresh`)
      .set("Cookie", `refresh_token=${oldRefresh}`);
    expect(replay.status).toBe(401);
    const afterReplay = await request(url)
      .post(`${API}/refresh`)
      .set("Cookie", `refresh_token=${newRefresh}`);
    expect(afterReplay.status).toBe(401);
    expect(
      await AuditLog.countDocuments({ action: "SESSION_REUSE_DETECTED", actorId: admin._id }),
    ).toBe(1);
  });

  it("logout is idempotent without a cookie", async () => {
    expect((await request(url).post(`${API}/logout`)).status).toBe(200);
  });
});
