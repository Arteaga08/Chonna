import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { serveAppForFile } from "../helpers/serve-app.js";

let url: string;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

describe("GET /settings/public", () => {
  it("answers empty contact defaults without creating the singleton", async () => {
    const response = await request(url).get("/api/v1/settings/public").expect(200);
    expect(response.body.data).toEqual({
      contact: {
        whatsapp: null,
        email: null,
        instagram: null,
        tiktok: null,
        facebook: null,
        linkedin: null,
      },
    });
  });
});

describe("admin settings", () => {
  it("requires an authenticated admin", async () => {
    expect((await request(url).get("/api/v1/admin/settings")).status).toBe(401);
    expect(
      (await request(url).patch("/api/v1/admin/settings/contact").send({ email: "a@b.mx" })).status,
    ).toBe(401);
  });

  it("updates only the fields sent, normalizes WhatsApp and audits the section without values", async () => {
    const { agent, admin } = await loginAdmin(url);

    await agent
      .patch("/api/v1/admin/settings/contact")
      .send({ whatsapp: "+52 (618) 123-4567", instagram: "https://instagram.com/chonna.ec" })
      .expect(200);
    const second = await agent
      .patch("/api/v1/admin/settings/contact")
      .send({ email: "Hola@Chonna.mx" })
      .expect(200);

    expect(second.body.data.contact).toMatchObject({
      whatsapp: "526181234567",
      instagram: "https://instagram.com/chonna.ec",
      email: "hola@chonna.mx",
      tiktok: null,
    });

    const audits = await AuditLog.find({ module: "settings" }).sort({ createdAt: 1 }).lean();
    expect(audits).toHaveLength(2);
    expect(audits[0]).toMatchObject({
      action: "SETTINGS_SECTION_UPDATED",
      metadata: { section: "contact", fields: "whatsapp,instagram" },
    });
    expect(audits[0]?.actorId?.toString()).toBe(admin._id.toString());
    expect(JSON.stringify(audits)).not.toMatch(/chonna\.ec|6181234567|hola@/);

    const publicRead = await request(url).get("/api/v1/settings/public").expect(200);
    expect(publicRead.body.data.contact.email).toBe("hola@chonna.mx");
  });

  it("clears a field with null or an empty string", async () => {
    const { agent } = await loginAdmin(url);
    await agent.patch("/api/v1/admin/settings/contact").send({ tiktok: "https://tiktok.com/@c" });
    const cleared = await agent
      .patch("/api/v1/admin/settings/contact")
      .send({ tiktok: "" })
      .expect(200);
    expect(cleared.body.data.contact.tiktok).toBeNull();
  });

  it("rejects invalid data with Spanish field messages and an empty body", async () => {
    const { agent } = await loginAdmin(url);
    const bad = await agent
      .patch("/api/v1/admin/settings/contact")
      .send({ whatsapp: "123", instagram: "http://insecure.com", email: "nope" })
      .expect(400);
    expect(bad.body.errors).toMatchObject({
      whatsapp: expect.stringMatching(/dígitos/),
      instagram: expect.stringMatching(/https/),
      email: "Ese correo no parece válido",
    });
    const empty = await agent.patch("/api/v1/admin/settings/contact").send({}).expect(400);
    expect(empty.body.code).toBe("VALIDATION_FAILED");
  });
});
