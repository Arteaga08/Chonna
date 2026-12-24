import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __setRevalidationForTests,
  requestRevalidation,
  revalidateWeb,
} from "../../src/services/revalidation.service.js";

const URL = "http://web.test/api/revalidate";
const SECRET = "s".repeat(48);

afterEach(() => __setRevalidationForTests(undefined));

function okFetch() {
  return vi.fn(async () => new Response(JSON.stringify({ revalidated: true }), { status: 200 }));
}

describe("revalidateWeb", () => {
  it("POSTs the deduplicated tags with the shared secret in a header (never in the body)", async () => {
    const fetchMock = okFetch();
    __setRevalidationForTests({ url: URL, secret: SECRET, fetch: fetchMock });

    await expect(revalidateWeb(["projects", "project:mi-caso", "projects"])).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe(URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-revalidate-secret"]).toBe(SECRET);
    expect(JSON.parse(init.body as string)).toEqual({ tags: ["projects", "project:mi-caso"] });
    expect(init.body as string).not.toContain(SECRET);
  });

  it("drops tags outside the closed list and skips the call when none is left", async () => {
    const fetchMock = okFetch();
    __setRevalidationForTests({ url: URL, secret: SECRET, fetch: fetchMock });
    await expect(revalidateWeb(["../etc", "project:Bad Slug"])).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is a no-op (false) when the web URL or secret is missing", async () => {
    const fetchMock = okFetch();
    __setRevalidationForTests({ url: undefined, secret: SECRET, fetch: fetchMock });
    await expect(revalidateWeb(["services"])).resolves.toBe(false);
    __setRevalidationForTests({ url: URL, secret: undefined, fetch: fetchMock });
    await expect(revalidateWeb(["services"])).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never throws: network errors and non-2xx answers resolve to false", async () => {
    __setRevalidationForTests({
      url: URL,
      secret: SECRET,
      fetch: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    });
    await expect(revalidateWeb(["services"])).resolves.toBe(false);

    __setRevalidationForTests({
      url: URL,
      secret: SECRET,
      fetch: vi.fn(async () => new Response("no", { status: 401 })),
    });
    await expect(revalidateWeb(["services"])).resolves.toBe(false);
  });

  it("aborts after the timeout and resolves to false", async () => {
    __setRevalidationForTests({
      url: URL,
      secret: SECRET,
      timeoutMs: 50,
      fetch: vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          }),
      ),
    });
    const started = Date.now();
    await expect(revalidateWeb(["settings"])).resolves.toBe(false);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe("requestRevalidation", () => {
  it("fires in the background and returns immediately", async () => {
    const fetchMock = okFetch();
    __setRevalidationForTests({ url: URL, secret: SECRET, fetch: fetchMock });
    expect(requestRevalidation(["services"])).toBeUndefined();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
  });
});
