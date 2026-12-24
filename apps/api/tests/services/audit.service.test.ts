import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { listAuditLogs, recordAudit } from "../../src/services/audit.service.js";
import { createAdmin } from "../helpers/users.js";
import { hmacIp } from "../../src/utils/crypto.js";

describe("recordAudit", () => {
  it("stores the action with module auth, actor, hashed IP and trimmed user agent", async () => {
    const actorId = new Types.ObjectId();
    await recordAudit({
      module: "auth",
      action: "LOGIN_SUCCEEDED",
      actorId,
      targetId: actorId,
      ip: "203.0.113.5",
      userAgent: "u".repeat(500),
      metadata: { step: "password" },
    });
    const entry = await AuditLog.findOne().lean();
    expect(entry).toMatchObject({
      action: "LOGIN_SUCCEEDED",
      module: "auth",
      actorType: "user",
      ipHash: hmacIp("203.0.113.5"),
      metadata: { step: "password" },
    });
    expect(entry?.actorId?.toString()).toBe(actorId.toString());
    expect(entry?.userAgent).toHaveLength(200);
    expect(JSON.stringify(entry)).not.toContain("203.0.113.5");
  });

  it("records an anonymous attempt without actor, and system actors", async () => {
    await recordAudit({ module: "auth", action: "LOGIN_FAILED", ip: "203.0.113.5" });
    await recordAudit({ module: "auth", action: "ADMIN_SEEDED", actorType: "system" });
    const entries = await AuditLog.find().sort({ createdAt: 1 }).lean();
    expect(entries[0]?.actorId).toBeUndefined();
    expect(entries[0]?.actorType).toBe("user");
    expect(entries[1]?.actorType).toBe("system");
  });

  it("is best-effort: a failed write never throws", async () => {
    const spy = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("db down"));
    await expect(recordAudit({ module: "auth", action: "LOGOUT" })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});

describe("recordAudit with domain modules", () => {
  it("stores the module it is given and accepts admin actions", async () => {
    await recordAudit({
      module: "settings",
      action: "SETTINGS_SECTION_UPDATED",
      metadata: { section: "contact" },
    });
    const entry = await AuditLog.findOne().lean();
    expect(entry).toMatchObject({ module: "settings", action: "SETTINGS_SECTION_UPDATED" });
  });
});

describe("listAuditLogs", () => {
  it("paginates newest first, filters by module and action, and never exposes ip or user agent", async () => {
    const admin = await createAdmin();
    await recordAudit({
      module: "auth",
      action: "LOGIN_SUCCEEDED",
      actorId: admin._id,
      ip: "203.0.113.9",
      userAgent: "UA",
    });
    await recordAudit({ module: "services", action: "SERVICE_CREATED", actorId: admin._id });
    await recordAudit({ module: "services", action: "SERVICE_UPDATED", actorId: admin._id });

    const all = await listAuditLogs({ page: 1, limit: 2 });
    expect(all.meta).toEqual({ total: 3, page: 1, limit: 2, pages: 2 });
    expect(all.items[0]?.action).toBe("SERVICE_UPDATED");
    expect(all.items[0]?.actor).toEqual({ id: admin._id.toString(), name: "Ana López" });
    expect(JSON.stringify(all.items)).not.toMatch(/ipHash|userAgent|203\.0\.113\.9/);

    const services = await listAuditLogs({ module: "services" });
    expect(services.meta.total).toBe(2);

    const created = await listAuditLogs({ action: "SERVICE_CREATED" });
    expect(created.items.map((i) => i.action)).toEqual(["SERVICE_CREATED"]);
  });

  it("filters by actor and date range", async () => {
    const a = await createAdmin();
    const b = await createAdmin();
    await recordAudit({ module: "leads", action: "LEAD_STATUS_CHANGED", actorId: a._id });
    await recordAudit({ module: "leads", action: "LEAD_STATUS_CHANGED", actorId: b._id });
    expect((await listAuditLogs({ actorId: b._id.toString() })).meta.total).toBe(1);

    const future = new Date(Date.now() + 60_000);
    expect((await listAuditLogs({ from: future })).meta.total).toBe(0);
    expect((await listAuditLogs({ to: future })).meta.total).toBe(2);
  });
});
