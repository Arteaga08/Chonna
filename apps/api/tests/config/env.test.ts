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
    const prod = { ...base, NODE_ENV: "production", INTERNAL_API_TOKEN: "t".repeat(48) };
    const cloudinaryVars = {
      CLOUDINARY_CLOUD_NAME: "chonna",
      CLOUDINARY_API_KEY: "123",
      CLOUDINARY_API_SECRET: "secret",
    };

    it("requires the Cloudinary credentials (image uploads are a core flow)", () => {
      const ready = { ...prod, CLIENT_URL: "https://chonna.mx", TRUST_PROXY_HOPS: "1" };
      expect(() => buildEnv(ready)).toThrow(/CLOUDINARY_CLOUD_NAME/);
      expect(() => buildEnv({ ...ready, ...cloudinaryVars, CLOUDINARY_API_SECRET: "" })).toThrow(
        /CLOUDINARY_API_SECRET/,
      );
    });

    it("keeps notifications and revalidation optional (fail-soft)", () => {
      const env = buildEnv({
        ...prod,
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
        ...cloudinaryVars,
      });
      expect(env.resendApiKey).toBeUndefined();
      expect(env.telegramBotToken).toBeUndefined();
      expect(env.webRevalidateUrl).toBeUndefined();
      expect(env.cloudinaryFolder).toBe("chonna/production");
    });

    it("requires INTERNAL_API_TOKEN (the web proxy must prove itself to lend the visitor IP)", () => {
      const { INTERNAL_API_TOKEN: _omitted, ...withoutToken } = prod;
      const ready = {
        ...withoutToken,
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
        ...cloudinaryVars,
      };
      expect(() => buildEnv(ready)).toThrow(/INTERNAL_API_TOKEN/);
      expect(() => buildEnv({ ...ready, INTERNAL_API_TOKEN: "short" })).toThrow(
        /INTERNAL_API_TOKEN/,
      );
    });

    it("requires CLIENT_URL and TRUST_PROXY_HOPS", () => {
      expect(() => buildEnv({ ...prod, TRUST_PROXY_HOPS: "1" })).toThrow(/CLIENT_URL/);
      expect(() => buildEnv({ ...prod, CLIENT_URL: "https://chonna.mx" })).toThrow(
        /TRUST_PROXY_HOPS/,
      );
    });

    it("enables rate limiting by default and accepts a full config", () => {
      const env = buildEnv({
        ...prod,
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
        ...cloudinaryVars,
      });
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
        INTERNAL_API_TOKEN: "t".repeat(48),
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
        CLOUDINARY_CLOUD_NAME: "chonna",
        CLOUDINARY_API_KEY: "123",
        CLOUDINARY_API_SECRET: "secret",
      };
      expect(buildEnv(prod).cookieSecure).toBe(true);
    });

    it("honors COOKIE_SECURE, rejects garbage and refuses false in production", () => {
      expect(buildEnv({ ...base, COOKIE_SECURE: "true" }).cookieSecure).toBe(true);
      expect(() => buildEnv({ ...base, COOKIE_SECURE: "yes" })).toThrow(/COOKIE_SECURE/);
      const prod = {
        ...base,
        NODE_ENV: "production",
        INTERNAL_API_TOKEN: "t".repeat(48),
        CLIENT_URL: "https://chonna.mx",
        TRUST_PROXY_HOPS: "1",
        CLOUDINARY_CLOUD_NAME: "chonna",
        CLOUDINARY_API_KEY: "123",
        CLOUDINARY_API_SECRET: "secret",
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

  describe("domain integrations", () => {
    it("defaults the Cloudinary folder and the Resend sender per environment", () => {
      const env = buildEnv(base);
      expect(env.cloudinaryFolder).toBe("chonna/development");
      expect(env.resendFromEmail).toBe("onboarding@resend.dev");
      expect(env.adminAlertEmails).toEqual([]);
    });

    it("splits ADMIN_ALERT_EMAIL by comma and rejects an invalid address", () => {
      const env = buildEnv({ ...base, ADMIN_ALERT_EMAIL: " a@chonna.mx , b@chonna.mx " });
      expect(env.adminAlertEmails).toEqual(["a@chonna.mx", "b@chonna.mx"]);
      expect(() => buildEnv({ ...base, ADMIN_ALERT_EMAIL: "a@chonna.mx,nope" })).toThrow(
        /ADMIN_ALERT_EMAIL/,
      );
    });

    it("requires a long REVALIDATE_SECRET and an http(s) WEB_REVALIDATE_URL when present", () => {
      expect(() => buildEnv({ ...base, REVALIDATE_SECRET: "short" })).toThrow(/REVALIDATE_SECRET/);
      expect(() => buildEnv({ ...base, WEB_REVALIDATE_URL: "ftp://x" })).toThrow(
        /WEB_REVALIDATE_URL/,
      );
      const env = buildEnv({
        ...base,
        WEB_REVALIDATE_URL: "http://localhost:3000/api/revalidate",
        REVALIDATE_SECRET: "r".repeat(48),
      });
      expect(env.webRevalidateUrl).toBe("http://localhost:3000/api/revalidate");
    });
  });
});
