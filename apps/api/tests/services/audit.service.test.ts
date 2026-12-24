import { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { recordAudit } from "../../src/services/audit.service.js";
import { hmacIp } from "../../src/utils/crypto.js";

describe("recordAudit", () => {
  it("stores the action with module auth, actor, hashed IP and trimmed user agent", async () => {
    const actorId = new Types.ObjectId();
    await recordAudit({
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
    await recordAudit({ action: "LOGIN_FAILED", ip: "203.0.113.5" });
    await recordAudit({ action: "ADMIN_SEEDED", actorType: "system" });
    const entries = await AuditLog.find().sort({ createdAt: 1 }).lean();
    expect(entries[0]?.actorId).toBeUndefined();
    expect(entries[0]?.actorType).toBe("user");
    expect(entries[1]?.actorType).toBe("system");
  });

  it("is best-effort: a failed write never throws", async () => {
    const spy = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("db down"));
    await expect(recordAudit({ action: "LOGOUT" })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});
