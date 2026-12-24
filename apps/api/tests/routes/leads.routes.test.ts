import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Lead } from "../../src/models/lead.model.js";
import { __setMailProviderForTests } from "../../src/services/mail-provider.js";
import { __setNotifierForTests } from "../../src/services/notifier.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { createService } from "../helpers/projects.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const PUBLIC = "/api/v1/leads";
const ADMIN = "/api/v1/admin/leads";
let url: string;
let notifyAdmin: ReturnType<typeof vi.fn>;
let sendMail: ReturnType<typeof vi.fn>;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

beforeEach(() => {
  notifyAdmin = vi.fn(async () => ({ sent: true }));
  sendMail = vi.fn(async () => ({ sent: true }));
  __setNotifierForTests({ notifyAdmin });
  __setMailProviderForTests({ send: sendMail });
});

afterEach(() => {
  __setNotifierForTests(undefined);
  __setMailProviderForTests("unset");
});

function validLead(overrides: Record<string, unknown> = {}) {
  return {
    name: "Ana López",
    email: "ana@example.com",
    phone: "+52 618 123 4567",
    company: "Café Durango",
    message: "Hola, queremos una campaña UGC para verano.",
    privacyAccepted: true,
    ...overrides,
  };
}

describe("POST /leads", () => {
  it("stores the lead and sends the full information by Telegram and email", async () => {
    const service = await createService({ name: "Campañas UGC" });
    const response = await request(url)
      .post(PUBLIC)
      .send(validLead({ service: service.id }))
      .expect(201);
    expect(response.body).toMatchObject({ status: "success", data: null });

    const lead = await Lead.findOne().lean();
    expect(lead).toMatchObject({ name: "Ana López", status: "new", company: "Café Durango" });
    expect(lead?.privacyAcceptedAt).toBeInstanceOf(Date);
    expect(lead).not.toHaveProperty("ip");

    await vi.waitFor(() => expect(notifyAdmin).toHaveBeenCalledOnce());
    const alert = notifyAdmin.mock.calls[0]![0] as { kind: string; title: string; body: string };
    expect(alert.kind).toBe("lead.created");
    for (const expected of [
      "Ana López",
      "ana@example.com",
      "+52 618 123 4567",
      "Café Durango",
      "Campañas UGC",
      "campaña UGC para verano",
      `/admin/leads/${lead?._id.toString()}`,
    ]) {
      expect(`${alert.title}\n${alert.body}`).toContain(expected);
    }

    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledOnce());
    const mail = sendMail.mock.calls[0]![0] as { to: string[]; subject: string; html: string };
    expect(mail.subject).toBe("Nuevo prospecto: Ana López");
    expect(mail.to).toEqual(["avisos@chonna.test"]);
    for (const expected of [
      "ana@example.com",
      "+52 618 123 4567",
      "Café Durango",
      "Campañas UGC",
    ]) {
      expect(mail.html).toContain(expected);
    }
  });

  it("answers the same 201 to a bot that fills the honeypot, storing and notifying nothing", async () => {
    const human = await request(url).post(PUBLIC).send(validLead()).expect(201);
    await vi.waitFor(() => expect(notifyAdmin).toHaveBeenCalledOnce());
    notifyAdmin.mockClear();
    sendMail.mockClear();
    await Lead.deleteMany({});

    const bot = await request(url)
      .post(PUBLIC)
      .send(validLead({ website: "https://spam.example" }))
      .expect(201);
    expect(bot.body).toEqual(human.body);
    expect(await Lead.countDocuments()).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(notifyAdmin).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("validates with Spanish messages per field", async () => {
    const response = await request(url)
      .post(PUBLIC)
      .send({ name: "A", email: "nope", message: "corto", privacyAccepted: false })
      .expect(400);
    expect(response.body.errors).toMatchObject({
      name: expect.any(String),
      email: "Ese correo no parece válido",
      message: expect.stringMatching(/al menos 10/),
      privacyAccepted: "Debes aceptar el aviso de privacidad",
    });
    expect(await Lead.countDocuments()).toBe(0);
  });

  it("refuses an inactive or unknown service", async () => {
    const hidden = await createService({ isActive: false });
    const inactive = await request(url)
      .post(PUBLIC)
      .send(validLead({ service: hidden.id }))
      .expect(400);
    expect(inactive.body.errors).toHaveProperty("service");
    await request(url)
      .post(PUBLIC)
      .send(validLead({ service: "0".repeat(24) }))
      .expect(400);
  });

  it("escapes markup and drops unknown fields (mass assignment)", async () => {
    await request(url)
      .post(PUBLIC)
      .send(
        validLead({
          message: "Hola <script>alert(1)</script> queremos web",
          status: "archived",
          statusHistory: [{ from: "new", to: "archived" }],
        }),
      )
      .expect(201);
    const lead = await Lead.findOne().lean();
    expect(lead?.message).not.toContain("<script>");
    expect(lead?.status).toBe("new");
    expect(lead?.statusHistory).toEqual([]);
  });

  it("keeps the lead and answers 201 when both notification channels fail", async () => {
    notifyAdmin.mockRejectedValue(new Error("telegram down"));
    sendMail.mockRejectedValue(new Error("resend down"));
    await request(url).post(PUBLIC).send(validLead()).expect(201);
    expect(await Lead.countDocuments()).toBe(1);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledOnce());
  });

  it("sends the email even when Telegram hangs, and vice versa", async () => {
    notifyAdmin.mockImplementation(() => new Promise(() => undefined));
    await request(url).post(PUBLIC).send(validLead()).expect(201);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledOnce());

    notifyAdmin.mockReset().mockResolvedValue({ sent: true });
    sendMail.mockReset().mockImplementation(() => new Promise(() => undefined));
    await request(url).post(PUBLIC).send(validLead()).expect(201);
    await vi.waitFor(() => expect(notifyAdmin).toHaveBeenCalledOnce());
  });

  it("answers 201 in the stub mode (no channel configured)", async () => {
    __setNotifierForTests(undefined);
    __setMailProviderForTests(undefined);
    await request(url).post(PUBLIC).send(validLead()).expect(201);
    expect(await Lead.countDocuments()).toBe(1);
  });
});

describe("admin leads", () => {
  async function seedLeads() {
    const branding = await createService({ name: "Branding" });
    const web = await createService({ name: "Web" });
    const base = { message: "Mensaje de prueba largo", privacyAcceptedAt: new Date() };
    const old = await Lead.create({
      ...base,
      name: "Beto Ruiz",
      email: "beto@example.com",
      service: branding._id,
      createdAt: new Date("2026-01-10"),
    });
    const recent = await Lead.create({
      ...base,
      name: "Carla (Agencia)",
      email: "carla@example.com",
      company: "Agencia.mx",
      service: web._id,
      status: "contacted",
      createdAt: new Date("2026-06-10T21:00:00Z"),
    });
    return { branding, web, old, recent };
  }

  it("requires an authenticated admin", async () => {
    expect((await request(url).get(ADMIN)).status).toBe(401);
    expect(
      (
        await request(url)
          .patch(`${ADMIN}/${"0".repeat(24)}/status`)
          .send({ status: "contacted" })
      ).status,
    ).toBe(401);
  });

  it("lists newest first with status, service, date and escaped text filters", async () => {
    const { agent } = await loginAdmin(url);
    const { branding, old, recent } = await seedLeads();

    const all = await agent.get(ADMIN).expect(200);
    expect(all.body.data.map((l: { id: string }) => l.id)).toEqual([recent.id, old.id]);
    expect(all.body.meta).toMatchObject({ total: 2, page: 1, limit: 20 });
    expect(all.body.data[0].service).toMatchObject({ name: "Web" });

    const oldest = await agent.get(`${ADMIN}?sort=createdAt`).expect(200);
    expect(oldest.body.data[0].id).toBe(old.id);

    expect((await agent.get(`${ADMIN}?status=contacted`).expect(200)).body.meta.total).toBe(1);
    expect((await agent.get(`${ADMIN}?service=${branding.id}`).expect(200)).body.meta.total).toBe(
      1,
    );
    const range = await agent.get(`${ADMIN}?from=2026-03-01&to=2026-12-31`).expect(200);
    expect(range.body.data.map((l: { id: string }) => l.id)).toEqual([recent.id]);
    const search = await agent
      .get(`${ADMIN}?search=${encodeURIComponent("(agencia)")}`)
      .expect(200);
    expect(search.body.meta.total).toBe(1);
    expect((await agent.get(`${ADMIN}?search=agencia.mx`).expect(200)).body.meta.total).toBe(1);
    expect((await agent.get(`${ADMIN}?search=beto@`).expect(200)).body.meta.total).toBe(1);

    const sameDay = await agent.get(`${ADMIN}?from=2026-06-10&to=2026-06-10`).expect(200);
    expect(sameDay.body.data.map((l: { id: string }) => l.id)).toEqual([recent.id]);

    await agent.get(`${ADMIN}?status=deleted`).expect(400);
    await agent.get(`${ADMIN}?sort=-name`).expect(400);
    await agent.get(`${ADMIN}?from=2026-12-31&to=2026-01-01`).expect(400);
  });

  it("follows new → contacted → archived → new, recording who changed it", async () => {
    const { agent, admin } = await loginAdmin(url);
    const { old } = await seedLeads();

    await agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "contacted" }).expect(200);
    await agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "archived" }).expect(200);
    const reopened = await agent
      .patch(`${ADMIN}/${old.id}/status`)
      .send({ status: "new" })
      .expect(200);
    expect(reopened.body.data.status).toBe("new");

    const detail = await agent.get(`${ADMIN}/${old.id}`).expect(200);
    expect(detail.body.data.statusHistory).toHaveLength(3);
    expect(detail.body.data.statusHistory[0]).toMatchObject({
      from: "new",
      to: "contacted",
      actor: { id: admin._id.toString(), name: "Ana López" },
    });

    const audit = await AuditLog.findOne({ action: "LEAD_STATUS_CHANGED" }).lean();
    expect(audit).toMatchObject({ module: "leads", metadata: { from: "new", to: "contacted" } });
  });

  it("refuses jumps and no-ops with 409", async () => {
    const { agent } = await loginAdmin(url);
    const { old } = await seedLeads();
    const jump = await agent
      .patch(`${ADMIN}/${old.id}/status`)
      .send({ status: "archived" })
      .expect(409);
    expect(jump.body.code).toBe("INVALID_STATUS_TRANSITION");
    await agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "new" }).expect(409);
    await agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "spam" }).expect(400);
    await agent
      .patch(`${ADMIN}/${"0".repeat(24)}/status`)
      .send({ status: "contacted" })
      .expect(404);
  });

  it("lets only one of two concurrent identical changes win", async () => {
    const { agent } = await loginAdmin(url);
    const { old } = await seedLeads();
    const results = await Promise.all([
      agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "contacted" }),
      agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "contacted" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await Lead.findById(old.id).lean())?.statusHistory).toHaveLength(1);
  });

  it("caps the status history at 50 entries", async () => {
    const { agent } = await loginAdmin(url);
    const { old } = await seedLeads();
    await Lead.updateOne(
      { _id: old.id },
      {
        $set: {
          statusHistory: Array.from({ length: 50 }, () => ({
            from: "archived",
            to: "new",
            changedAt: new Date(),
            actorId: null,
          })),
        },
      },
    );
    await agent.patch(`${ADMIN}/${old.id}/status`).send({ status: "contacted" }).expect(200);
    const lead = await Lead.findById(old.id).lean();
    expect(lead?.statusHistory).toHaveLength(50);
    expect(lead?.statusHistory.at(-1)).toMatchObject({ from: "new", to: "contacted" });
  });
});
