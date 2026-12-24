import { describe, expect, it, vi } from "vitest";
import { buildUpstreamRequest, forwardToApi, isSafePath, type ProxyConfig } from "./proxy";

const config: ProxyConfig = {
  apiUrl: "http://api.internal:4000",
  internalToken: "t".repeat(48),
  trustProxyHops: 1,
};

function incoming(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  return new Request(`http://localhost:3000/api/v1/${path}`, init);
}

describe("isSafePath", () => {
  it("accepts plain segments", () => {
    expect(isSafePath(["admin", "services", "64b0c0ffee0123456789abcd"])).toBe(true);
    expect(isSafePath(["auth", "2fa", "enroll", "begin"])).toBe(true);
  });

  it("rejects traversal, empty and odd segments", () => {
    expect(isSafePath([])).toBe(false);
    expect(isSafePath([".."])).toBe(false);
    expect(isSafePath(["admin", ""])).toBe(false);
    expect(isSafePath(["admin", "a/b"])).toBe(false);
    expect(isSafePath(["admin", "%2e%2e"])).toBe(false);
    expect(isSafePath(["admin", "a?b=1"])).toBe(false);
  });
});

describe("buildUpstreamRequest", () => {
  it("targets the API under /api/v1 and keeps the query", () => {
    const { url } = buildUpstreamRequest(
      incoming("admin/leads?status=new&page=2"),
      ["admin", "leads"],
      config,
    );
    expect(url).toBe("http://api.internal:4000/api/v1/admin/leads?status=new&page=2");
  });

  it("forwards only allow-listed headers plus the internal token and visitor IP", () => {
    const request = incoming("auth/me", {
      headers: {
        cookie: "access_token=abc",
        origin: "http://localhost:3000",
        "user-agent": "jest",
        "x-forwarded-for": "9.9.9.9, 203.0.113.7",
        "x-internal-token": "forged",
        "x-client-ip": "6.6.6.6",
        authorization: "Bearer nope",
        host: "evil.example",
      },
    });
    const { headers } = buildUpstreamRequest(request, ["auth", "me"], config);

    expect(headers.get("cookie")).toBe("access_token=abc");
    expect(headers.get("origin")).toBe("http://localhost:3000");
    expect(headers.get("user-agent")).toBe("jest");
    expect(headers.get("x-internal-token")).toBe(config.internalToken);
    expect(headers.get("x-client-ip")).toBe("203.0.113.7");
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("host")).toBeNull();
    expect(headers.get("x-forwarded-for")).toBeNull();
  });

  it("always sends x-client-ip, even when the visitor IP is unknown", () => {
    const { headers } = buildUpstreamRequest(incoming("auth/me"), ["auth", "me"], config);
    expect(headers.get("x-client-ip")).toBe("unknown");
  });

  it("omits the internal token when none is configured", () => {
    const { headers } = buildUpstreamRequest(incoming("auth/me"), ["auth", "me"], {
      ...config,
      internalToken: undefined,
    });
    expect(headers.get("x-internal-token")).toBeNull();
  });

  it("gives image uploads a longer timeout", () => {
    expect(
      buildUpstreamRequest(
        incoming("admin/media/images", { method: "POST" }),
        ["admin", "media", "images"],
        config,
      ).timeoutMs,
    ).toBeGreaterThan(buildUpstreamRequest(incoming("auth/me"), ["auth", "me"], config).timeoutMs);
  });
});

describe("forwardToApi", () => {
  it("returns 404 for an unsafe path without calling the API", async () => {
    const fetcher = vi.fn();
    const response = await forwardToApi(incoming("x"), ["..", "etc"], config, fetcher);
    expect(response.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("relays status, body and every Set-Cookie, and forbids caching", async () => {
    const upstream = new Response(
      JSON.stringify({ status: "success", data: { next: "twoFactor" } }),
      {
        status: 200,
        headers: { "content-type": "application/json", "transfer-encoding": "chunked" },
      },
    );
    upstream.headers.append("set-cookie", "pending_2fa_token=a; Path=/api/v1/auth; HttpOnly");
    upstream.headers.append("set-cookie", "other=b; Path=/; HttpOnly");
    const fetcher = vi.fn().mockResolvedValue(upstream);

    const response = await forwardToApi(
      incoming("auth/login", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }),
      ["auth", "login"],
      config,
      fetcher,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "success", data: { next: "twoFactor" } });
    expect(response.headers.getSetCookie()).toHaveLength(2);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("transfer-encoding")).toBeNull();
  });

  it("answers 502 in plain Spanish when the API is unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError("fetch failed ECONNREFUSED 10.0.0.1"));
    const response = await forwardToApi(incoming("auth/me"), ["auth", "me"], config, fetcher);
    const body = await response.json();
    expect(response.status).toBe(502);
    expect(body.message).toBe("No pudimos conectar con el servidor, intenta de nuevo");
    expect(JSON.stringify(body)).not.toContain("ECONNREFUSED");
  });

  it("does not send a body on GET", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await forwardToApi(incoming("auth/me"), ["auth", "me"], config, fetcher);
    const init = fetcher.mock.calls[0]?.[1] as RequestInit;
    expect(init.body).toBeUndefined();
  });
});
