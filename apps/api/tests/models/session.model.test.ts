import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { Session } from "../../src/models/session.model.js";

describe("Session model", () => {
  it("requires user, hash, family, session version and expiry", async () => {
    await expect(Session.create({})).rejects.toThrow();
  });

  it("enforces a unique token hash", async () => {
    await Session.createIndexes();
    const base = {
      userId: new Types.ObjectId(),
      familyId: "f",
      sessionVersion: 0,
      expiresAt: new Date(Date.now() + 1000),
    };
    await Session.create({ ...base, tokenHash: "h" });
    await expect(Session.create({ ...base, tokenHash: "h" })).rejects.toMatchObject({
      code: 11000,
    });
  });

  it("declares a TTL index on expiresAt", async () => {
    await Session.createIndexes();
    const indexes = await Session.collection.indexes();
    const ttl = indexes.find((i) => i.key.expiresAt === 1);
    expect(ttl?.expireAfterSeconds).toBe(0);
  });
});
