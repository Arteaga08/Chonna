import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const ID = "0".repeat(24);
const ADMIN_ROUTES: [method: "get" | "post" | "patch" | "delete", path: string][] = [
  ["get", "/settings"],
  ["patch", "/settings/contact"],
  ["get", "/services"],
  ["post", "/services"],
  ["patch", "/services/order"],
  ["get", `/services/${ID}`],
  ["patch", `/services/${ID}`],
  ["delete", `/services/${ID}`],
  ["get", "/projects"],
  ["post", "/projects"],
  ["get", `/projects/${ID}`],
  ["patch", `/projects/${ID}`],
  ["delete", `/projects/${ID}`],
  ["post", `/projects/${ID}/publish`],
  ["post", `/projects/${ID}/archive`],
  ["post", `/projects/${ID}/gallery`],
  ["patch", `/projects/${ID}/gallery/order`],
  ["delete", `/projects/${ID}/gallery/${ID}`],
  ["post", "/media/images"],
  ["post", "/media/video-signature"],
  ["post", "/media/videos"],
  ["delete", `/media/${ID}`],
  ["get", "/leads"],
  ["get", `/leads/${ID}`],
  ["patch", `/leads/${ID}/status`],
  ["get", "/audit-logs"],
];

let url: string;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

describe("admin router guard", () => {
  it.each(ADMIN_ROUTES)("%s /admin%s answers 401 without a session", async (method, path) => {
    const response = await request(url)[method](`/api/v1/admin${path}`).send({});
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
  });

  it("answers 401 with a forged access cookie", async () => {
    const response = await request(url)
      .get("/api/v1/admin/leads")
      .set("Cookie", "access_token=forged.jwt.value");
    expect(response.status).toBe(401);
  });
});

describe("GET /admin/audit-logs", () => {
  it("lists the activity with filters and never exposes the IP hash or user agent", async () => {
    const { agent } = await loginAdmin(url);
    await agent
      .patch("/api/v1/admin/settings/contact")
      .send({ email: "hola@chonna.mx" })
      .expect(200);

    const all = await agent.get("/api/v1/admin/audit-logs").expect(200);
    expect(all.body.meta.total).toBe(await AuditLog.countDocuments());
    expect(JSON.stringify(all.body)).not.toMatch(/ipHash|userAgent/);
    expect(all.headers["cache-control"]).toBe("no-store");

    const settings = await agent.get("/api/v1/admin/audit-logs?module=settings").expect(200);
    expect(settings.body.data).toHaveLength(1);
    expect(settings.body.data[0]).toMatchObject({
      action: "SETTINGS_SECTION_UPDATED",
      actor: { name: "Ana López" },
    });

    await agent.get("/api/v1/admin/audit-logs?module=hack").expect(400);
    await agent.get("/api/v1/admin/audit-logs?action=DROP").expect(400);
  });
});
