import { User } from "../../src/models/user.model.js";
import { encryptSecret } from "../../src/utils/crypto.js";
import { generateSecret } from "otplib";

const TEST_PASSWORD = "una frase larga y segura";

let counter = 0;

/** Creates an admin without 2FA. */
async function createAdmin(overrides: Partial<{ email: string; password: string }> = {}) {
  counter += 1;
  return User.create({
    email: overrides.email ?? `admin${counter}-${Date.now()}@chonna.mx`,
    password: overrides.password ?? TEST_PASSWORD,
    firstName: "Ana",
    paternalLastName: "López",
    maternalLastName: "Ruiz",
  });
}

/** Creates an admin with 2FA already enabled and returns the plain secret. */
async function createAdminWithTwoFactor() {
  const admin = await createAdmin();
  const secret = generateSecret();
  await User.updateOne(
    { _id: admin._id },
    { $set: { "twoFactor.secret": encryptSecret(secret), "twoFactor.enabled": true } },
  );
  return { admin, secret };
}

export { createAdmin, createAdminWithTwoFactor, TEST_PASSWORD };
