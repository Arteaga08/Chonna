import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { closeServedApps, serveApp } from "./helpers/serve-app.js";

afterEach(closeServedApps);

describe("GET /api/v1/health", () => {
  it("responds 200 with the standard success envelope", async () => {
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "success",
      message: "OK",
      data: { uptime: expect.any(Number) },
    });
  });
});

describe("GET /api/v1/health/ready", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("responds 200 when Mongo is connected and answers ping", async () => {
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
  });

  it("responds 503 when readyState is not 1", async () => {
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(0);
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.status).toBe("error");
  });

  it("responds 503 when the admin ping fails", async () => {
    vi.spyOn(mongoose.connection, "db", "get").mockReturnValue({
      admin: () => ({ ping: () => Promise.reject(new Error("cluster down")) }),
    } as unknown as typeof mongoose.connection.db);
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.status).toBe("error");
  });
});

describe("unknown routes and malformed bodies", () => {
  it("responds 404 'fail' for an unknown route", async () => {
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/nope");

    expect(response.status).toBe(404);
    expect(response.body.status).toBe("fail");
  });

  it("responds 400 (not 500) for malformed JSON", async () => {
    const api = await serveApp(buildApp());
    const response = await api
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{bad json");

    expect(response.status).toBe(400);
    expect(response.body.status).toBe("fail");
  });

  it("sets security headers and hides x-powered-by", async () => {
    const api = await serveApp(buildApp());
    const response = await api.get("/api/v1/health");

    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });
});
