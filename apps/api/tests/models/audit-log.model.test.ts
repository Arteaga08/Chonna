import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";

const base = { action: "LOGIN_SUCCEEDED", module: "auth", actorType: "user" };

describe("AuditLog model", () => {
  it("creates an entry with a createdAt and no updatedAt", async () => {
    const entry = await AuditLog.create({ ...base, actorId: new Types.ObjectId(), ipHash: "h" });
    expect(entry.createdAt).toBeInstanceOf(Date);
    expect((entry.toObject() as Record<string, unknown>).updatedAt).toBeUndefined();
  });

  it("rejects an unknown action or actor type", async () => {
    await expect(AuditLog.create({ ...base, action: "NOPE" })).rejects.toThrow();
    await expect(AuditLog.create({ ...base, actorType: "robot" })).rejects.toThrow();
  });

  it("caps the stored user agent", async () => {
    await expect(AuditLog.create({ ...base, userAgent: "x".repeat(201) })).rejects.toThrow();
  });

  it("is append-only: updates, replaces and deletes are refused", async () => {
    const entry = await AuditLog.create(base);
    await expect(
      AuditLog.updateOne({ _id: entry._id }, { $set: { action: "LOGOUT" } }),
    ).rejects.toThrow(/append-only/);
    await expect(
      AuditLog.findOneAndUpdate({ _id: entry._id }, { $set: { action: "LOGOUT" } }),
    ).rejects.toThrow(/append-only/);
    await expect(AuditLog.replaceOne({ _id: entry._id }, base)).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteOne({ _id: entry._id })).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/);
    await expect(AuditLog.findOneAndDelete({ _id: entry._id })).rejects.toThrow(/append-only/);
    entry.action = "LOGOUT";
    await expect(entry.save()).rejects.toThrow(/append-only/);
    expect(await AuditLog.countDocuments()).toBe(1);
  });

  it("indexes actorId and module by recency", async () => {
    await AuditLog.createIndexes();
    const keys = (await AuditLog.collection.indexes()).map((i) => JSON.stringify(i.key));
    expect(keys).toContain(JSON.stringify({ actorId: 1, createdAt: -1 }));
    expect(keys).toContain(JSON.stringify({ module: 1, createdAt: -1 }));
  });
});
