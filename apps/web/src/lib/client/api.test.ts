import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, resetSessionRedirect } from "./api";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const expired = { status: "fail", message: "Tu sesión expiró", code: "SESSION_EXPIRED" };

afterEach(() => {
  vi.unstubAllGlobals();
  resetSessionRedirect();
});

describe("apiRequest", () => {
  it("returns data and meta on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ status: "success", data: [1], meta: { total: 1 } })),
    );
    const result = await apiRequest<number[]>("/admin/services");
    expect(result).toEqual({ ok: true, data: [1], meta: { total: 1 } });
  });

  it("sends JSON bodies with the right header, and FormData untouched", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ status: "success", data: null }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/admin/services", { method: "POST", json: { name: "x" } });
    const jsonInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(jsonInit.body).toBe('{"name":"x"}');
    expect(new Headers(jsonInit.headers).get("content-type")).toBe("application/json");

    const form = new FormData();
    await apiRequest("/admin/media/images", { method: "POST", formData: form });
    const formInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(formInit.body).toBe(form);
    expect(new Headers(formInit.headers).get("content-type")).toBeNull();
  });

  it("maps API failures to code, errors and status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        json(
          {
            status: "fail",
            message: "Datos inválidos",
            errors: { name: "Falta" },
            code: "VALIDATION_FAILED",
          },
          400,
        ),
      ),
    );
    expect(await apiRequest("/admin/services", { method: "POST", json: {} })).toEqual({
      ok: false,
      status: 400,
      code: "VALIDATION_FAILED",
      errors: { name: "Falta" },
      message: "Datos inválidos",
    });
  });

  it("reports a network failure as status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const result = await apiRequest("/admin/services");
    expect(result).toMatchObject({ ok: false, status: 0 });
  });

  it("treats a non-JSON failure body as a generic failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html>boom</html>", { status: 500 })),
    );
    expect(await apiRequest("/admin/services")).toMatchObject({
      ok: false,
      status: 500,
      code: undefined,
    });
  });

  it("refreshes the session once and retries when the access token expired", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(expired, 401))
      .mockResolvedValueOnce(json({ status: "success", data: null }))
      .mockResolvedValueOnce(json({ status: "success", data: "ok" }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest("/admin/leads");

    expect(result).toEqual({ ok: true, data: "ok", meta: undefined });
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      "/api/v1/admin/leads",
      "/api/v1/auth/refresh",
      "/api/v1/admin/leads",
    ]);
  });

  it("shares one refresh between simultaneous expired requests", async () => {
    let refreshes = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/auth/refresh")) {
        refreshes += 1;
        return json({ status: "success", data: null });
      }
      return refreshes === 0 ? json(expired, 401) : json({ status: "success", data: "ok" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await Promise.all([
      apiRequest("/admin/leads"),
      apiRequest("/admin/services"),
      apiRequest("/admin/projects"),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    expect(refreshes).toBe(1);
  });

  it("sends the user to the login with ?next= when the refresh fails", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign, pathname: "/admin/leads", search: "?page=2" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(expired, 401)));

    const result = await apiRequest("/admin/leads");

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(assign).toHaveBeenCalledWith("/admin/login?next=%2Fadmin%2Fleads%3Fpage%3D2");
  });

  it("does not try to refresh for /auth/* calls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ status: "fail", message: "No", code: "UNAUTHENTICATED" }, 401));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/auth/2fa/verify", { method: "POST", json: { code: "123456" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
