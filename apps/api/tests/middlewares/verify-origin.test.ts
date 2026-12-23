import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { errorHandler } from "../../src/middlewares/error-handler.js";
import { verifyOrigin } from "../../src/middlewares/verify-origin.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";

afterEach(closeServedApps);

async function api() {
  const app = express();
  app.use(verifyOrigin(["https://chonna.mx"]));
  app.all("/x", (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return serveApp(app);
}

describe("verifyOrigin", () => {
  it("allows a whitelisted origin on a mutating request", async () => {
    const response = await (await api()).post("/x").set("Origin", "https://chonna.mx");
    expect(response.status).toBe(200);
  });

  it("rejects an unknown origin with 403 and its error code", async () => {
    const response = await (await api()).post("/x").set("Origin", "https://evil.example");
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("allows requests without Origin/Referer", async () => {
    const response = await (await api()).post("/x");
    expect(response.status).toBe(200);
  });

  it("falls back to Referer when Origin is absent", async () => {
    const response = await (await api()).post("/x").set("Referer", "https://evil.example/page");
    expect(response.status).toBe(403);
  });

  it("does not check safe methods", async () => {
    const response = await (await api()).get("/x").set("Origin", "https://evil.example");
    expect(response.status).toBe(200);
  });
});
