import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll } from "vitest";
import { closeFileServers } from "./helpers/serve-app.js";

/**
 * Real in-memory Mongo (no ODM mocks) per test file. The env vars required by
 * config/env.ts are set before any app code is imported so loadEnv() does not throw.
 * Standalone mongod for now; switch to MongoMemoryReplSet when a milestone needs transactions.
 */
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-with-at-least-48-characters-000000";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-with-at-least-48-characters-0";
process.env.ENCRYPTION_KEY = "test-encryption-key-32-characters!";
process.env.AUDIT_IP_HMAC_KEY = "test-audit-ip-hmac-key-32-characters";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.ADMIN_ALERT_EMAIL = "avisos@chonna.test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/chonna_test_placeholder";

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri("chonna_test"));
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await closeFileServers();
  await mongoose.disconnect();
  await mongoServer.stop();
});
