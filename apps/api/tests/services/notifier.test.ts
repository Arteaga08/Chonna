import { describe, expect, it, vi } from "vitest";
import { logger } from "../../src/config/logger.js";
import { createTelegramNotifier, TELEGRAM_MAX_LENGTH } from "../../src/services/notifier.js";

const TOKEN = "123456:SECRET-TOKEN";
const alert = { kind: "lead.created", title: "Nuevo prospecto", body: "Ana · ana@example.com" };

describe("createTelegramNotifier", () => {
  it("sends plain text to the configured chat", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    const notifier = createTelegramNotifier({ botToken: TOKEN, chatId: "42", fetch: fetchMock });

    await expect(notifier.notifyAdmin(alert)).resolves.toEqual({ sent: true });
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ chat_id: "42", disable_web_page_preview: true });
    expect(body.text).toBe("Nuevo prospecto\n\nAna · ana@example.com");
    expect(body).not.toHaveProperty("parse_mode");
  });

  it("trims the text to Telegram's limit", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    const notifier = createTelegramNotifier({ botToken: TOKEN, chatId: "42", fetch: fetchMock });
    await notifier.notifyAdmin({ ...alert, body: "x".repeat(10_000) });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).text.length).toBeLessThanOrEqual(TELEGRAM_MAX_LENGTH);
  });

  it("never throws on network errors, non-2xx or timeout, and never logs the token", async () => {
    const warn = vi.spyOn(logger, "warn");
    const failures = [
      vi.fn(async () => {
        throw new Error(`connect ECONNREFUSED https://api.telegram.org/bot${TOKEN}`);
      }),
      vi.fn(async () => new Response("bad", { status: 500 })),
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          }),
      ),
    ];
    for (const fetchMock of failures) {
      const notifier = createTelegramNotifier({
        botToken: TOKEN,
        chatId: "42",
        fetch: fetchMock,
        timeoutMs: 50,
      });
      await expect(notifier.notifyAdmin(alert)).resolves.toEqual({ sent: false });
    }
    expect(JSON.stringify(warn.mock.calls)).not.toContain("SECRET-TOKEN");
    warn.mockRestore();
  });

  it("is an honest stub without configuration: logs the kind only, never the content", async () => {
    const info = vi.spyOn(logger, "info");
    const fetchMock = vi.fn();
    const notifier = createTelegramNotifier({
      botToken: undefined,
      chatId: "42",
      fetch: fetchMock,
    });
    await expect(notifier.notifyAdmin(alert)).resolves.toEqual({ sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.stringify(info.mock.calls)).toContain("lead.created");
    expect(JSON.stringify(info.mock.calls)).not.toContain("ana@example.com");
    info.mockRestore();
  });
});
