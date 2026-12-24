import { describe, expect, it } from "vitest";
import { resolveVisitorIp } from "./client-ip";

describe("resolveVisitorIp", () => {
  it("takes the entry the trusted proxies appended (hops from the right)", () => {
    const headers = new Headers({ "x-forwarded-for": "9.9.9.9, 203.0.113.7" });
    expect(resolveVisitorIp(headers, 1)).toBe("203.0.113.7");
  });

  it("ignores spoofed entries placed before the trusted ones", () => {
    const headers = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 203.0.113.7" });
    expect(resolveVisitorIp(headers, 1)).toBe("203.0.113.7");
    expect(resolveVisitorIp(headers, 2)).toBe("2.2.2.2");
  });

  it("returns 'unknown' when the header is missing or hops is zero", () => {
    expect(resolveVisitorIp(new Headers(), 1)).toBe("unknown");
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
    expect(resolveVisitorIp(headers, 0)).toBe("unknown");
  });

  it("returns 'unknown' when there are fewer entries than hops", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
    expect(resolveVisitorIp(headers, 2)).toBe("unknown");
  });

  it("returns 'unknown' for values that are not an IP address", () => {
    const headers = new Headers({ "x-forwarded-for": "not-an-ip" });
    expect(resolveVisitorIp(headers, 1)).toBe("unknown");
  });

  it("accepts IPv6", () => {
    const headers = new Headers({ "x-forwarded-for": "2001:db8::1" });
    expect(resolveVisitorIp(headers, 1)).toBe("2001:db8::1");
  });
});
