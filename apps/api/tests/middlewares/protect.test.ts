import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { errorHandler } from "../../src/middlewares/error-handler.js";
import { protect } from "../../src/middlewares/protect.js";
import { restrictTo } from "../../src/middlewares/restrict-to.js";
import { User } from "../../src/models/user.model.js";
import { ACCESS_COOKIE_NAME } from "../../src/utils/cookies.js";
import {
  signAccessToken,
  signPendingEnrollmentToken,
  signPendingTwoFactorToken,
} from "../../src/utils/jwt.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";
import { createAdmin, createAdminWithTwoFactor } from "../helpers/users.js";

afterEach(closeServedApps);

async function api() {
  const app = express();
  app.use(cookieParser());
  app.get("/admin", protect, restrictTo("admin"), (req, res) => {
    res.json({ user: req.user });
  });
  app.get("/nobody", protect, restrictTo(), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return serveApp(app);
}

const cookie = (token: string) => `${ACCESS_COOKIE_NAME}=${token}`;

describe("protect", () => {
  it("loads req.user from a valid access cookie of an admin with 2FA", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const token = signAccessToken({ sub: admin._id.toString(), role: "admin", sessionVersion: 0 });
    const response = await (await api()).get("/admin").set("Cookie", cookie(token));
    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: admin._id.toString(), role: "admin" });
  });

  it("rejects a missing cookie with 401 UNAUTHENTICATED", async () => {
    const response = await (await api()).get("/admin");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
  });

  it("rejects garbage and tokens signed with another secret", async () => {
    const server = await api();
    expect((await server.get("/admin").set("Cookie", cookie("garbage"))).status).toBe(401);
    const forged = jwt.sign({ sub: "x", role: "admin", purpose: "access" }, "z".repeat(48));
    expect((await server.get("/admin").set("Cookie", cookie(forged))).status).toBe(401);
  });

  it("rejects an expired token with SESSION_EXPIRED", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const expired = jwt.sign(
      { sub: admin._id.toString(), role: "admin", sessionVersion: 0, purpose: "access" },
      env.jwtSecret,
      { algorithm: "HS256", expiresIn: -10 },
    );
    const response = await (await api()).get("/admin").set("Cookie", cookie(expired));
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("SESSION_EXPIRED");
  });

  it("never accepts a pending token as an access token", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const claims = { sub: admin._id.toString(), sessionVersion: 0 };
    const server = await api();
    expect(
      (await server.get("/admin").set("Cookie", cookie(signPendingTwoFactorToken(claims)))).status,
    ).toBe(401);
    expect(
      (await server.get("/admin").set("Cookie", cookie(signPendingEnrollmentToken(claims)))).status,
    ).toBe(401);
  });

  it("rejects a token whose sessionVersion is stale (mass revocation)", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const token = signAccessToken({ sub: admin._id.toString(), role: "admin", sessionVersion: 0 });
    await User.updateOne({ _id: admin._id }, { $inc: { sessionVersion: 1 } });
    const response = await (await api()).get("/admin").set("Cookie", cookie(token));
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("SESSION_EXPIRED");
  });

  it("rejects a token of a deleted user", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const token = signAccessToken({ sub: admin._id.toString(), role: "admin", sessionVersion: 0 });
    await User.deleteOne({ _id: admin._id });
    expect((await (await api()).get("/admin").set("Cookie", cookie(token))).status).toBe(401);
  });

  it("rejects an admin without 2FA even with a well-formed token", async () => {
    const admin = await createAdmin();
    const token = signAccessToken({ sub: admin._id.toString(), role: "admin", sessionVersion: 0 });
    const response = await (await api()).get("/admin").set("Cookie", cookie(token));
    expect(response.status).toBe(401);
  });
});

describe("restrictTo", () => {
  it("answers 403 FORBIDDEN when the role is not allowed", async () => {
    const { admin } = await createAdminWithTwoFactor();
    const token = signAccessToken({ sub: admin._id.toString(), role: "admin", sessionVersion: 0 });
    const response = await (await api()).get("/nobody").set("Cookie", cookie(token));
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("FORBIDDEN");
  });
});
