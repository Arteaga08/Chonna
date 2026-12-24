import { describe, expect, it, vi } from "vitest";
import { createResendMailProvider } from "../../src/services/resend-mail-provider.js";

const input = { to: ["a@chonna.mx", "b@chonna.mx"], subject: "Hola", html: "<p>x</p>" };

describe("createResendMailProvider", () => {
  it("sends to every recipient from the configured sender", async () => {
    const send = vi.fn(async () => ({ data: { id: "1" }, error: null }));
    const provider = createResendMailProvider({ emails: { send } } as never, "avisos@chonna.mx");
    await expect(provider.send(input)).resolves.toEqual({ sent: true });
    expect(send).toHaveBeenCalledWith(
      { from: "avisos@chonna.mx", to: input.to, subject: "Hola", html: "<p>x</p>" },
      undefined,
    );
  });

  it("turns a provider error or a thrown error into sent:false, never an exception", async () => {
    const rejected = createResendMailProvider(
      { emails: { send: vi.fn(async () => ({ data: null, error: { message: "bad" } })) } } as never,
      "x@chonna.mx",
    );
    await expect(rejected.send(input)).resolves.toEqual({ sent: false });

    const throwing = createResendMailProvider(
      {
        emails: {
          send: vi.fn(async () => {
            throw new Error("network");
          }),
        },
      } as never,
      "x@chonna.mx",
    );
    await expect(throwing.send(input)).resolves.toEqual({ sent: false });
  });
});
