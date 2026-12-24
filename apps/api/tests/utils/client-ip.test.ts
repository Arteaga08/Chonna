import type { Request } from "express";
import { describe, expect, it } from "vitest";
import {
  clientIpKey,
  hasValidInternalToken,
  isTrustedServerRequest,
  resolveClientIp,
} from "../../src/utils/client-ip.js";

const TOKEN = "t".repeat(48);

function fakeReq(headers: Record<string, string>, ip = "10.0.0.9"): Request {
  return { headers, ip } as unknown as Request;
}

describe("resolveClientIp", () => {
  it("uses the forwarded IP only when the internal token matches", () => {
    const req = fakeReq({ "x-internal-token": TOKEN, "x-client-ip": "203.0.113.7" });
    expect(resolveClientIp(req, TOKEN)).toBe("203.0.113.7");
  });

  it("ignores x-client-ip with a wrong, missing or unconfigured token", () => {
    expect(
      resolveClientIp(fakeReq({ "x-internal-token": "bad", "x-client-ip": "203.0.113.7" }), TOKEN),
    ).toBe("10.0.0.9");
    expect(resolveClientIp(fakeReq({ "x-client-ip": "203.0.113.7" }), TOKEN)).toBe("10.0.0.9");
    expect(
      resolveClientIp(
        fakeReq({ "x-internal-token": TOKEN, "x-client-ip": "203.0.113.7" }),
        undefined,
      ),
    ).toBe("10.0.0.9");
  });

  it("ignores a forwarded value that is not an IP", () => {
    const req = fakeReq({ "x-internal-token": TOKEN, "x-client-ip": "not-an-ip" });
    expect(resolveClientIp(req, TOKEN)).toBe("10.0.0.9");
  });

  it("falls back to 'unknown' without any IP", () => {
    expect(resolveClientIp({ headers: {} } as unknown as Request, undefined)).toBe("unknown");
  });
});

describe("hasValidInternalToken / isTrustedServerRequest", () => {
  it("compares the token and distinguishes server-only requests", () => {
    expect(hasValidInternalToken(fakeReq({ "x-internal-token": TOKEN }), TOKEN)).toBe(true);
    expect(hasValidInternalToken(fakeReq({ "x-internal-token": TOKEN }), undefined)).toBe(false);
    expect(isTrustedServerRequest(fakeReq({ "x-internal-token": TOKEN }), TOKEN)).toBe(true);
    expect(
      isTrustedServerRequest(
        fakeReq({ "x-internal-token": TOKEN, "x-client-ip": "203.0.113.7" }),
        TOKEN,
      ),
    ).toBe(false);
  });
});

describe("clientIpKey", () => {
  it("groups IPv6 addresses by /56 and keeps IPv4 as is", () => {
    const a = clientIpKey(fakeReq({}, "2001:db8:abcd:12ff::1"), undefined);
    const b = clientIpKey(fakeReq({}, "2001:db8:abcd:12aa::2"), undefined);
    expect(a).toBe(b);
    expect(clientIpKey(fakeReq({}, "198.51.100.4"), undefined)).toBe("198.51.100.4");
  });
});
