import bcrypt from "bcrypt";
import { describe, expect, it } from "vitest";
import { User } from "../../src/models/user.model.js";

const input = {
  email: "  Ana@Chonna.MX ",
  password: "una frase larga y segura",
  firstName: "Ana",
  paternalLastName: "López",
  maternalLastName: "Ruiz",
};

describe("User model", () => {
  it("normalizes the email, defaults to admin with 2FA off and session version 0", async () => {
    const user = await User.create(input);
    expect(user.email).toBe("ana@chonna.mx");
    expect(user.role).toBe("admin");
    expect(user.sessionVersion).toBe(0);
    expect(user.twoFactor.enabled).toBe(false);
  });

  it("hashes the password with bcrypt on create and never stores plain text", async () => {
    const created = await User.create(input);
    const user = await User.findById(created._id).select("+password");
    expect(user?.password).not.toBe(input.password);
    expect(await bcrypt.compare(input.password, user?.password ?? "")).toBe(true);
    expect(await user?.comparePassword(input.password)).toBe(true);
    expect(await user?.comparePassword("otra")).toBe(false);
  });

  it("uses 12 bcrypt rounds", async () => {
    const created = await User.create(input);
    const user = await User.findById(created._id).select("+password");
    expect(user?.password.startsWith("$2b$12$")).toBe(true);
  });

  it("re-hashes only when the password changes", async () => {
    const created = await User.create(input);
    const first = (await User.findById(created._id).select("+password"))!;
    const hashBefore = first.password;
    first.firstName = "Ana María";
    await first.save();
    expect((await User.findById(created._id).select("+password"))?.password).toBe(hashBefore);

    first.password = "otra frase muy larga";
    await first.save();
    const after = await User.findById(created._id).select("+password");
    expect(after?.password).not.toBe(hashBefore);
    expect(await after?.comparePassword("otra frase muy larga")).toBe(true);
  });

  it("hides password and the 2FA secret by default", async () => {
    const created = await User.create(input);
    await User.updateOne({ _id: created._id }, { $set: { "twoFactor.secret": "cipher" } });
    const plain = (await User.findById(created._id))!.toObject();
    expect(plain.password).toBeUndefined();
    expect(plain.twoFactor.secret).toBeUndefined();
    const withSecret = await User.findById(created._id).select("+twoFactor.secret");
    expect(withSecret?.twoFactor.secret).toBe("cipher");
  });

  it("enforces a unique email and the three-part name", async () => {
    await User.createIndexes();
    await User.create(input);
    await expect(User.create({ ...input, email: "ANA@chonna.mx" })).rejects.toMatchObject({
      code: 11000,
    });
    await expect(
      User.create({ ...input, email: "b@chonna.mx", maternalLastName: undefined }),
    ).rejects.toThrow();
  });

  it("rejects roles other than admin", async () => {
    await expect(User.create({ ...input, role: "customer" })).rejects.toThrow();
  });
});
