import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import { resetAdminTwoFactor } from "../../src/scripts/reset-admin-two-factor.js";
import { issueSession } from "../../src/services/session.service.js";
import { createAdminWithTwoFactor } from "../helpers/users.js";

describe("resetAdminTwoFactor", () => {
  it("wipes the whole 2FA state, revokes sessions and audits", async () => {
    const { admin } = await createAdminWithTwoFactor();
    await User.updateOne(
      { _id: admin._id },
      {
        $set: {
          "twoFactor.failedAttempts": 3,
          "twoFactor.lockedUntil": new Date(Date.now() + 60_000),
          "twoFactor.lastUsedStep": 5,
        },
      },
    );
    await issueSession(admin._id, admin.sessionVersion);

    const result = await resetAdminTwoFactor({ email: admin.email.toUpperCase() });
    expect(result.outcome).toBe("reset");

    const user = await User.findById(admin._id).select("+twoFactor.secret").lean();
    expect(user?.twoFactor).toEqual({ enabled: false });
    expect(user?.sessionVersion).toBe(1);
    expect(await Session.countDocuments({ userId: admin._id, revokedAt: null })).toBe(0);
    const entry = await AuditLog.findOne({ action: "TWO_FACTOR_RESET" }).lean();
    expect(entry?.actorType).toBe("system");
    expect(entry?.targetId?.toString()).toBe(admin._id.toString());
  });

  it("reports not-found for an unknown email without side effects", async () => {
    const result = await resetAdminTwoFactor({ email: "nadie@chonna.mx" });
    expect(result.outcome).toBe("not-found");
    expect(await AuditLog.countDocuments()).toBe(0);
  });
});
