import { describe, expect, it } from "vitest";
import { readServerEnv } from "./env";

const token = "t".repeat(48);

describe("readServerEnv", () => {
  it("reads a complete production configuration", () => {
    const env = readServerEnv({
      NODE_ENV: "production",
      API_INTERNAL_URL: "http://api.railway.internal:8080/",
      INTERNAL_API_TOKEN: token,
      TRUST_PROXY_HOPS: "1",
    });
    expect(env).toEqual({
      apiUrl: "http://api.railway.internal:8080",
      internalToken: token,
      trustProxyHops: 1,
    });
  });

  it("requires the API url", () => {
    expect(() => readServerEnv({ NODE_ENV: "development" })).toThrow(/API_INTERNAL_URL/);
  });

  it("rejects a url that is not http(s)", () => {
    expect(() => readServerEnv({ NODE_ENV: "development", API_INTERNAL_URL: "ftp://x" })).toThrow(
      /API_INTERNAL_URL/,
    );
  });

  it("makes the token and the hop count optional in development", () => {
    const env = readServerEnv({
      NODE_ENV: "development",
      API_INTERNAL_URL: "http://localhost:4000",
    });
    expect(env.internalToken).toBeUndefined();
    expect(env.trustProxyHops).toBe(0);
  });

  it("requires a strong token and the hop count in production", () => {
    const base = { NODE_ENV: "production", API_INTERNAL_URL: "http://api:4000" };
    expect(() => readServerEnv({ ...base, TRUST_PROXY_HOPS: "1" })).toThrow(/INTERNAL_API_TOKEN/);
    expect(() =>
      readServerEnv({ ...base, INTERNAL_API_TOKEN: "short", TRUST_PROXY_HOPS: "1" }),
    ).toThrow(/INTERNAL_API_TOKEN/);
    expect(() => readServerEnv({ ...base, INTERNAL_API_TOKEN: token })).toThrow(/TRUST_PROXY_HOPS/);
  });

  it("rejects a short token even in development when one is given", () => {
    expect(() =>
      readServerEnv({
        NODE_ENV: "development",
        API_INTERNAL_URL: "http://localhost:4000",
        INTERNAL_API_TOKEN: "short",
      }),
    ).toThrow(/INTERNAL_API_TOKEN/);
  });

  it("rejects a non-numeric hop count", () => {
    expect(() =>
      readServerEnv({
        NODE_ENV: "development",
        API_INTERNAL_URL: "http://localhost:4000",
        TRUST_PROXY_HOPS: "x",
      }),
    ).toThrow(/TRUST_PROXY_HOPS/);
  });
});
