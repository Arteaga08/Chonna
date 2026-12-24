import { describe, expect, it } from "vitest";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import { seedAdmin } from "../../src/scripts/seed-admin.js";
import { issueSession } from "../../src/services/session.service.js";

const input = {
  email: "Ana@Chonna.mx",
  password: "una frase larga y segura",
  firstName: "Ana",
  paternalLastName: "López",
  maternalLastName: "Ruiz",
  allowOverwriteExisting: false,
};

describe("seedAdmin", () => {
  it("creates an admin with a hashed password and 2FA off, and audits it as a system action", async () => {
    const result = await seedAdmin(input);
    expect(result.outcome).toBe("created");

    const user = await User.findOne({ email: "ana@chonna.mx" }).select("+password");
    expect(user?.role).toBe("admin");
    expect(user?.twoFactor.enabled).toBe(false);
    expect(await user?.comparePassword(input.password)).toBe(true);

    const entry = await AuditLog.findOne({ action: "ADMIN_SEEDED" }).lean();
    expect(entry?.actorType).toBe("system");
    expect(entry?.targetId?.toString()).toBe(user?._id.toString());
    expect(JSON.stringify(entry)).not.toContain("ana@chonna.mx");
  });

  it("refuses to touch an existing admin unless overwrite is allowed", async () => {
    await seedAdmin(input);
    await expect(seedAdmin({ ...input, password: "otra frase muy larga 2" })).rejects.toThrow(
      /--overwrite-existing/,
    );
    const user = await User.findOne({ email: "ana@chonna.mx" }).select("+password");
    expect(await user?.comparePassword(input.password)).toBe(true);
  });

  it("overwrites an existing admin, keeps 2FA, and revokes sessions and live access tokens", async () => {
    await seedAdmin(input);
    const user = (await User.findOne({ email: "ana@chonna.mx" }))!;
    await User.updateOne({ _id: user._id }, { $set: { "twoFactor.enabled": true } });
    await issueSession(user._id, user.sessionVersion);

    const result = await seedAdmin({
      ...input,
      password: "otra frase muy larga 2",
      allowOverwriteExisting: true,
    });
    expect(result.outcome).toBe("updated");

    const updated = await User.findOne({ email: "ana@chonna.mx" }).select("+password");
    expect(await updated?.comparePassword("otra frase muy larga 2")).toBe(true);
    expect(updated?.twoFactor.enabled).toBe(true);
    expect(updated?.sessionVersion).toBe(1);
    expect(await Session.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
  });

  it("enforces the password policy and the three-part name", async () => {
    await expect(seedAdmin({ ...input, password: "corta" })).rejects.toThrow(
      /al menos 12 caracteres/,
    );
    await expect(seedAdmin({ ...input, password: "xx-ana-xx-xx-xx" })).rejects.toThrow(
      /no puede contener tu correo/,
    );
    await expect(seedAdmin({ ...input, maternalLastName: "" })).rejects.toThrow(/apellido materno/);
    expect(await User.countDocuments()).toBe(0);
  });
});
