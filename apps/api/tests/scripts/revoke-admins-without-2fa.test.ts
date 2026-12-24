import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import { revokeAdminsWithoutTwoFactor } from "../../src/scripts/revoke-admins-without-2fa.js";
import { issueSession } from "../../src/services/session.service.js";
import { createAdmin, createAdminWithTwoFactor } from "../helpers/users.js";

describe("revokeAdminsWithoutTwoFactor", () => {
  it("revokes only admins without 2FA and leaves the others untouched", async () => {
    const weak = await createAdmin();
    const { admin: strong } = await createAdminWithTwoFactor();
    await issueSession(weak._id, weak.sessionVersion);
    await issueSession(strong._id, strong.sessionVersion);

    const result = await revokeAdminsWithoutTwoFactor();

    expect(result.revokedCount).toBe(1);
    expect(await Session.countDocuments({ userId: weak._id, revokedAt: null })).toBe(0);
    expect(await Session.countDocuments({ userId: strong._id, revokedAt: null })).toBe(1);
    expect((await User.findById(weak._id))?.sessionVersion).toBe(1);
    expect((await User.findById(strong._id))?.sessionVersion).toBe(0);
    const entries = await AuditLog.find({ action: "ADMIN_SESSIONS_REVOKED" }).lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.targetId?.toString()).toBe(weak._id.toString());
  });

  it("is a no-op when everyone has 2FA", async () => {
    await createAdminWithTwoFactor();
    expect((await revokeAdminsWithoutTwoFactor()).revokedCount).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });
});
