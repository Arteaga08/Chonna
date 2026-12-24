import { describe, expect, it } from "vitest";
import { buildEnv } from "../../src/config/env.js";

const base = {
  NODE_ENV: "development",
  JWT_SECRET: "a".repeat(48),
  JWT_REFRESH_SECRET: "b".repeat(48),
  ENCRYPTION_KEY: "c".repeat(32),
  AUDIT_IP_HMAC_KEY: "d".repeat(32),
  MONGODB_URI: "mongodb://127.0.0.1:27017/chonna_dev",
};

describe("buildEnv", () => {
  it("builds a frozen env with defaults in development", () => {
    const env = buildEnv(base);
    expect(env.port).toBe(4000);
    expect(env.clientUrl).toBe("http://localhost:3000");
    expect(env.rateLimitEnabled).toBe(false);
    expect(Object.isFrozen(env)).toBe(true);
  });

  it("rejects an invalid or missing NODE_ENV", () => {
    expect(() => buildEnv({ ...base, NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
    expect(() => buildEnv({ ...base, NODE_ENV: undefined })).toThrow(/NODE_ENV/);
  });

  it("rejects a missing required variable", () => {
    expect(() => buildEnv({ ...base, MONGODB_URI: undefined })).toThrow(/MONGODB_URI/);
  });

  it("rejects short secrets", () => {
    expect(() => buildEnv({ ...base, JWT_SECRET: "short" })).toThrow(/JWT_SECRET/);
    expect(() => buildEnv({ ...base, ENCRYPTION_KEY: "short" })).toThrow(/ENCRYPTION_KEY/);
  });

  it("rejects a Mongo URI without an explicit database name", () => {
    expect(() => buildEnv({ ...base, MONGODB_URI: "mongodb://127.0.0.1:27017" })).toThrow(
      /nombre de la base/,
    );
    expect(() => buildEnv({ ...base, MONGODB_URI: "mongodb://127.0.0.1:27017/?x=1" })).toThrow(
      /nombre de la base/,
    );
  });

  it("rejects an invalid PORT", () => {
    expect(() => buildEnv({ ...base, PORT: "abc" })).toThrow(/PORT/);
  });

  describe("production", () => {
    const prod = { ...base, NODE_ENV: "production" };

    it("requires CLIENT_URL and TRUST_PROXY_HOPS", () => {
      expect(() => buildEnv({ ...prod, TRUST_PROXY_HOPS: "1" })).toThrow(/CLIENT_URL/);
      expect(() => buildEnv({ ...prod, CLIENT_URL: "https://chonna.mx" })).toThrow(
        /TRUST_PROXY_HOPS/,
      );
    });

    it("enables rate limiting by default and accepts a full config", () => {
      const env = buildEnv({ ...prod, CLIENT_URL: "https://chonna.mx", TRUST_PROXY_HOPS: "1" });
      expect(env.rateLimitEnabled).toBe(true);
      expect(env.trustProxyHops).toBe(1);
    });
  });

  it("honors an explicit RATE_LIMIT_ENABLED and rejects garbage", () => {
    expect(buildEnv({ ...base, RATE_LIMIT_ENABLED: "true" }).rateLimitEnabled).toBe(true);
    expect(() => buildEnv({ ...base, RATE_LIMIT_ENABLED: "yes" })).toThrow(/RATE_LIMIT_ENABLED/);
  });

  describe("auth settings", () => {
    it("requires AUDIT_IP_HMAC_KEY with at least 32 characters in every environment", () => {
      expect(() => buildEnv({ ...base, AUDIT_IP_HMAC_KEY: undefined })).toThrow(
        /AUDIT_IP_HMAC_KEY/,
      );
      expect(() => buildEnv({ ...base, AUDIT_IP_HMAC_KEY: "short" })).toThrow(/AUDIT_IP_HMAC_KEY/);
    });

    it("exposes fixed token lifetimes (15 min access, 30 days refresh)", () => {
      const env = buildEnv(base);
      expect(env.accessTokenTtl).toBe("15m");
      expect(env.refreshTokenTtlDays).toBe(30);
    });

    it("sets cookieSecure on by default except in development/test", () => {
      expect(buildEnv(base).cookieSecure).toBe(false);
      expect(buildEnv({ ...base, NODE_ENV: "test" }).cookieSecure).toBe(false);
      const prod = {
        ...base,
        NODE_ENV: "production",
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
      };
      expect(buildEnv(prod).cookieSecure).toBe(true);
    });

    it("honors COOKIE_SECURE, rejects garbage and refuses false in production", () => {
      expect(buildEnv({ ...base, COOKIE_SECURE: "true" }).cookieSecure).toBe(true);
      expect(() => buildEnv({ ...base, COOKIE_SECURE: "yes" })).toThrow(/COOKIE_SECURE/);
      const prod = {
        ...base,
        NODE_ENV: "production",
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
      };
      expect(() => buildEnv({ ...prod, COOKIE_SECURE: "false" })).toThrow(/COOKIE_SECURE/);
    });

    it("treats COOKIE_DOMAIN as optional", () => {
      expect(buildEnv(base).cookieDomain).toBeUndefined();
      expect(buildEnv({ ...base, COOKIE_DOMAIN: ".chonna.mx" }).cookieDomain).toBe(".chonna.mx");
    });

    it("requires INTERNAL_API_TOKEN to be a long secret when present", () => {
      expect(buildEnv(base).internalApiToken).toBeUndefined();
      expect(() => buildEnv({ ...base, INTERNAL_API_TOKEN: "short" })).toThrow(
        /INTERNAL_API_TOKEN/,
      );
      expect(
        buildEnv({ ...base, INTERNAL_API_TOKEN: "t".repeat(48) }).internalApiToken,
      ).toHaveLength(48);
    });

    it("reads the optional seed admin variables", () => {
      expect(buildEnv(base).seedAdmin.email).toBeUndefined();
      const env = buildEnv({ ...base, SEED_ADMIN_EMAIL: "a@chonna.mx", SEED_ADMIN_PASSWORD: "x" });
      expect(env.seedAdmin.email).toBe("a@chonna.mx");
      expect(env.seedAdmin.password).toBe("x");
    });
  });
});
