import request from "supertest";
import { createAdminWithTwoFactor, TEST_PASSWORD } from "./users.js";
import { totpAtOffset } from "./totp.js";

/**
 * Real login (password + TOTP) against a served app, returning a cookie-carrying agent. Admin
 * route tests go through the same `protect` path as production, never a hand-made token.
 */
async function loginAdmin(url: string) {
  const { admin, secret } = await createAdminWithTwoFactor();
  const agent = request.agent(url);
  await agent
    .post("/api/v1/auth/login")
    .send({ email: admin.email, password: TEST_PASSWORD })
    .expect(200);
  await agent
    .post("/api/v1/auth/2fa/verify")
    .send({ code: totpAtOffset(secret) })
    .expect(200);
  return { admin, agent };
}

export { loginAdmin };
