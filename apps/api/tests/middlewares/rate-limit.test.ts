import cookieParser from "cookie-parser";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signPendingEnrollmentToken, signPendingTwoFactorToken } from "../../src/utils/jwt.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";

afterEach(() => {
  closeServedApps();
  delete process.env.RATE_LIMIT_ENABLED;
});

/** `env` is a frozen singleton, so each test re-evaluates the module graph with the limiter ON. */
async function loadLimiters(enabled: boolean) {
  vi.resetModules();
  process.env.RATE_LIMIT_ENABLED = enabled ? "true" : "false";
  return import("../../src/middlewares/rate-limit.js");
}

async function loginApi(enabled = true) {
  const limiters = await loadLimiters(enabled);
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json());
  app.use(cookieParser());
  app.post(
    "/login",
    limiters.loginRateLimiter,
    limiters.loginAccountRateLimiter,
    limiters.loginEmailCeilingRateLimiter,
    (req, res) => {
      res.status(req.body.ok ? 200 : 401).json({ status: "x" });
    },
  );
  app.post("/2fa", limiters.twoFactorRateLimiter, (_req, res) => {
    res.status(200).json({ status: "x" });
  });
  return serveApp(app);
}

const attempt = (
  api: Awaited<ReturnType<typeof loginApi>>,
  email: string,
  ip: string,
  ok = false,
) => api.post("/login").set("X-Forwarded-For", ip).send({ email, password: "x", ok });

describe("login rate limiters", () => {
  beforeEach(() => vi.resetModules());

  it("blocks the 6th failure for the same email from the same IP with a plain 429", async () => {
    const api = await loginApi();
    for (let i = 0; i < 5; i += 1) {
      expect((await attempt(api, "a@chonna.mx", "198.51.100.1")).status).toBe(401);
    }
    const blocked = await attempt(api, "a@chonna.mx", "198.51.100.1");
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMITED");
    expect(blocked.body.message).toMatch(/intenta de nuevo/i);
  });

  it("normalizes the email so casing and spaces do not dodge the account limit", async () => {
    const api = await loginApi();
    for (let i = 0; i < 5; i += 1)
      await attempt(api, i % 2 ? " A@Chonna.MX " : "a@chonna.mx", "198.51.100.1");
    expect((await attempt(api, "A@CHONNA.MX", "198.51.100.1")).status).toBe(429);
  });

  it("does not let a stranger lock the owner out from another IP", async () => {
    const api = await loginApi();
    for (let i = 0; i < 5; i += 1) await attempt(api, "a@chonna.mx", "198.51.100.1");
    expect((await attempt(api, "a@chonna.mx", "198.51.100.2")).status).toBe(401);
  });

  it("caps a single IP at 10 failures across emails", async () => {
    const api = await loginApi();
    for (let i = 0; i < 10; i += 1) {
      expect((await attempt(api, `user${i}@chonna.mx`, "198.51.100.1")).status).toBe(401);
    }
    expect((await attempt(api, "other@chonna.mx", "198.51.100.1")).status).toBe(429);
  });

  it("caps a distributed attack on one email at 30 failures", async () => {
    const api = await loginApi();
    for (let i = 0; i < 30; i += 1) {
      expect((await attempt(api, "a@chonna.mx", `198.51.100.${i + 10}`)).status).toBe(401);
    }
    expect((await attempt(api, "a@chonna.mx", "198.51.100.200")).status).toBe(429);
  });

  it("successful logins do not spend the quota", async () => {
    const api = await loginApi();
    for (let i = 0; i < 12; i += 1) {
      expect((await attempt(api, "a@chonna.mx", "198.51.100.1", true)).status).toBe(200);
    }
    expect((await attempt(api, "a@chonna.mx", "198.51.100.1")).status).toBe(401);
  });

  it("is a no-op when RATE_LIMIT_ENABLED is false", async () => {
    const api = await loginApi(false);
    for (let i = 0; i < 20; i += 1) {
      expect((await attempt(api, "a@chonna.mx", "198.51.100.1")).status).toBe(401);
    }
  });
});

describe("two-factor rate limiter", () => {
  const claims = (sub: string) => ({ sub, sessionVersion: 0 });
  const post = (api: Awaited<ReturnType<typeof loginApi>>, token?: string, ip = "198.51.100.1") => {
    const req = api.post("/2fa").set("X-Forwarded-For", ip);
    return token ? req.set("Cookie", `pending_2fa_token=${token}`) : req;
  };

  it("allows 10 requests per pending token, counting by account (login or enrollment tokens)", async () => {
    const api = await loginApi();
    const login = signPendingTwoFactorToken(claims("u1"));
    const setup = signPendingEnrollmentToken(claims("u1"));
    for (let i = 0; i < 5; i += 1) expect((await post(api, login)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) expect((await post(api, setup)).status).toBe(200);
    const blocked = await post(api, login, "198.51.100.77");
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMITED");
  });

  it("does not share the bucket between accounts", async () => {
    const api = await loginApi();
    const first = signPendingTwoFactorToken(claims("u1"));
    for (let i = 0; i < 10; i += 1) await post(api, first);
    expect((await post(api, signPendingTwoFactorToken(claims("u2")))).status).toBe(200);
  });

  it("falls back to the IP when the token is missing or invalid", async () => {
    const api = await loginApi();
    for (let i = 0; i < 5; i += 1) await post(api);
    for (let i = 0; i < 5; i += 1) await post(api, "garbage");
    expect((await post(api)).status).toBe(429);
    expect((await post(api, undefined, "198.51.100.9")).status).toBe(200);
  });
});

describe("lead rate limiter", () => {
  beforeEach(() => vi.resetModules());

  async function leadApi() {
    const limiters = await loadLimiters(true);
    const app = express();
    app.set("trust proxy", true);
    app.use(express.json());
    app.post("/leads", limiters.leadRateLimiter, (_req, res) => {
      res.status(201).json({ status: "success" });
    });
    return serveApp(app);
  }

  it("allows 10 submissions per IP in 15 minutes and answers the 11th with a Spanish 429", async () => {
    const api = await leadApi();
    for (let n = 0; n < 10; n += 1) {
      await api.post("/leads").set("X-Forwarded-For", "198.51.100.7").send({}).expect(201);
    }
    const blocked = await api.post("/leads").set("X-Forwarded-For", "198.51.100.7").send({});
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: "RATE_LIMITED" });
    expect(blocked.body.message).toMatch(/intenta de nuevo/);

    await api.post("/leads").set("X-Forwarded-For", "198.51.100.8").send({}).expect(201);
  });
});
