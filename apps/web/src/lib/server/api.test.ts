import { describe, expect, it, vi } from "vitest";
import { requestApi } from "./api";
import type { ProxyConfig } from "./proxy";

const config: ProxyConfig = {
  apiUrl: "http://api:4000",
  internalToken: "t".repeat(48),
  trustProxyHops: 1,
};
const visitor = new Headers({ "x-forwarded-for": "203.0.113.7" });

describe("requestApi", () => {
  it("sends cookie, token and visitor IP without caching", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "success", data: { a: 1 }, meta: { total: 1 } })),
      );
    const result = await requestApi(
      "/admin/leads?page=1",
      { cookie: "access_token=abc", incoming: visitor },
      config,
      fetcher,
    );

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api:4000/api/v1/admin/leads?page=1");
    const headers = new Headers(init.headers);
    expect(headers.get("cookie")).toBe("access_token=abc");
    expect(headers.get("x-internal-token")).toBe(config.internalToken);
    expect(headers.get("x-client-ip")).toBe("203.0.113.7");
    expect(init.cache).toBe("no-store");
    expect(result).toEqual({ ok: true, data: { a: 1 }, meta: { total: 1 } });
  });

  it("returns a failure with status and code, never throwing", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ status: "fail", message: "No autenticado", code: "UNAUTHENTICATED" }),
          { status: 401 },
        ),
      );
    expect(
      await requestApi("/auth/me", { cookie: undefined, incoming: visitor }, config, fetcher),
    ).toMatchObject({
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("returns status 0 when the API is unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    expect(
      await requestApi("/auth/me", { cookie: "x=1", incoming: visitor }, config, fetcher),
    ).toMatchObject({ ok: false, status: 0 });
  });
});
