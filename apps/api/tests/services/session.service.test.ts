import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import {
  issueSession,
  revokeAllForUser,
  revokeSession,
  rotateSession,
} from "../../src/services/session.service.js";
import { hashRefreshToken } from "../../src/utils/crypto.js";

const DAY_MS = 24 * 60 * 60 * 1000;

async function createUser() {
  return User.create({
    email: `u${Math.random()}@chonna.mx`,
    password: "una frase larga y segura",
    firstName: "A",
    paternalLastName: "B",
    maternalLastName: "C",
  });
}

describe("issueSession", () => {
  it("returns a raw token, stores only its HMAC and expires in ~30 days", async () => {
    const user = await createUser();
    const issued = await issueSession(user._id, user.sessionVersion, { userAgent: "jest" });
    const stored = await Session.findOne({ userId: user._id });
    expect(stored?.tokenHash).toBe(hashRefreshToken(issued.rawToken));
    expect(stored?.tokenHash).not.toBe(issued.rawToken);
    expect(JSON.stringify(stored)).not.toContain(issued.rawToken);
    const ttl = (stored?.expiresAt.getTime() ?? 0) - Date.now();
    expect(ttl).toBeGreaterThan(29.9 * DAY_MS);
    expect(ttl).toBeLessThanOrEqual(30 * DAY_MS);
    expect(stored?.userAgent).toBe("jest");
  });
});

describe("rotateSession", () => {
  it("revokes the old session, issues a new one in the same family and renews the expiry", async () => {
    const user = await createUser();
    const first = await issueSession(user._id, user.sessionVersion);
    const rotated = await rotateSession(first.rawToken);
    expect(rotated.rawToken).not.toBe(first.rawToken);
    expect(rotated.userId.toString()).toBe(user._id.toString());

    const old = await Session.findOne({ tokenHash: hashRefreshToken(first.rawToken) });
    const next = await Session.findOne({ tokenHash: hashRefreshToken(rotated.rawToken) });
    expect(old?.revokedAt).toBeInstanceOf(Date);
    expect(old?.rotatedAt).toBeInstanceOf(Date);
    expect(next?.revokedAt).toBeUndefined();
    expect(next?.familyId).toBe(old?.familyId);
    expect(next!.expiresAt.getTime()).toBeGreaterThanOrEqual(old!.expiresAt.getTime());
  });

  it("rejects an unknown token with 401 and touches nothing", async () => {
    await expect(rotateSession("f".repeat(64))).rejects.toMatchObject({ statusCode: 401 });
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("detects reuse of a rotated token: 401, whole family revoked, audited", async () => {
    const user = await createUser();
    const first = await issueSession(user._id, user.sessionVersion);
    const second = await rotateSession(first.rawToken);

    await expect(rotateSession(first.rawToken)).rejects.toMatchObject({
      statusCode: 401,
      code: "SESSION_EXPIRED",
    });

    expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    await expect(rotateSession(second.rawToken)).rejects.toMatchObject({ statusCode: 401 });
    const audit = await AuditLog.findOne({ action: "SESSION_REUSE_DETECTED" });
    expect(audit?.actorId?.toString()).toBe(user._id.toString());
  });

  it("does not touch other families of the same user on reuse", async () => {
    const user = await createUser();
    const laptop = await issueSession(user._id, user.sessionVersion);
    const phone = await issueSession(user._id, user.sessionVersion);
    const laptop2 = await rotateSession(laptop.rawToken);
    await expect(rotateSession(laptop.rawToken)).rejects.toThrow();
    expect((await rotateSession(phone.rawToken)).rawToken).toBeTruthy();
    expect(laptop2.rawToken).toBeTruthy();
  });

  it("rejects an expired token without treating it as reuse", async () => {
    const user = await createUser();
    const issued = await issueSession(user._id, user.sessionVersion);
    await Session.updateOne(
      { userId: user._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    await expect(rotateSession(issued.rawToken)).rejects.toMatchObject({ statusCode: 401 });
    expect(await AuditLog.countDocuments({ action: "SESSION_REUSE_DETECTED" })).toBe(0);
  });

  it("two parallel refreshes with the same token never leave a live session behind", async () => {
    // Security invariant, not "exactly one winner": the loser compromises the family, and the winner
    // may notice that before returning (then both are rejected). Either way: at most one success,
    // at least one rejection, and nothing alive afterwards, so a stolen token cannot keep a session.
    for (let round = 0; round < 25; round += 1) {
      const user = await createUser();
      const issued = await issueSession(user._id, user.sessionVersion);

      const results = await Promise.allSettled([
        rotateSession(issued.rawToken),
        rotateSession(issued.rawToken),
      ]);

      expect(results.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(1);
      expect(results.filter((r) => r.status === "rejected").length).toBeGreaterThanOrEqual(1);
      expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    }
  });
});

describe("revokeSession", () => {
  it("revokes one session by raw token and returns its owner", async () => {
    const user = await createUser();
    const issued = await issueSession(user._id, user.sessionVersion);
    const owner = await revokeSession(issued.rawToken);
    expect(owner?.toString()).toBe(user._id.toString());
    await expect(rotateSession(issued.rawToken)).rejects.toThrow();
  });

  it("is a no-op (undefined) for an unknown or already revoked token", async () => {
    expect(await revokeSession("a".repeat(64))).toBeUndefined();
    const user = await createUser();
    const issued = await issueSession(user._id, user.sessionVersion);
    await revokeSession(issued.rawToken);
    expect(await revokeSession(issued.rawToken)).toBeUndefined();
  });
});

describe("revokeAllForUser", () => {
  it("revokes every live session and bumps sessionVersion, leaving other users alone", async () => {
    const user = await createUser();
    const other = await createUser();
    await issueSession(user._id, user.sessionVersion);
    await issueSession(user._id, user.sessionVersion);
    await issueSession(other._id, other.sessionVersion);

    await revokeAllForUser(user._id);

    expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    expect(await Session.countDocuments({ userId: other._id, revokedAt: null })).toBe(1);
    expect((await User.findById(user._id))?.sessionVersion).toBe(1);
    expect((await User.findById(other._id))?.sessionVersion).toBe(0);
  });

  it("accepts a string id", async () => {
    const user = await createUser();
    await revokeAllForUser(new Types.ObjectId(user._id).toString());
    expect((await User.findById(user._id))?.sessionVersion).toBe(1);
  });
});
