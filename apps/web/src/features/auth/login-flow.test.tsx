// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";

const replace = vi.fn();
const refresh = vi.fn();
// Same identity on every render, like the real router: the resume effect depends on it.
const router = { replace, refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { LoginFlow } from "./login-flow";

const ok = (data: unknown): ApiResult<unknown> => ({ ok: true, data, meta: undefined });
const fail = (status: number, code?: string, errors?: Record<string, string>): ApiResult<unknown> =>
  ({ ok: false, status, code, errors, message: undefined }) as ApiResult<unknown>;

async function submitCredentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/correo/i), "ana@chonna.mx");
  await user.type(screen.getByLabelText(/contraseña/i), "una-contraseña-larga");
  await user.click(screen.getByRole("button", { name: "Continuar" }));
}

beforeEach(() => {
  apiRequest.mockReset();
  replace.mockReset();
  refresh.mockReset();
  sessionStorage.clear();
});

describe("LoginFlow", () => {
  it("logs in with password and then the 2FA code, and lands on the requested page", async () => {
    apiRequest
      .mockResolvedValueOnce(ok({ next: "twoFactor" }))
      .mockResolvedValueOnce(ok({ user: {} }));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin/leads" resume={false} />);

    await submitCredentials(user);
    expect(apiRequest).toHaveBeenCalledWith("/auth/login", {
      method: "POST",
      json: { email: "ana@chonna.mx", password: "una-contraseña-larga" },
    });

    await user.type(await screen.findByLabelText(/código de verificación/i), "123456");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(apiRequest).toHaveBeenLastCalledWith("/auth/2fa/verify", {
      method: "POST",
      json: { code: "123456" },
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/leads"));
    expect(refresh).toHaveBeenCalled();
  });

  it("shows wrong credentials inline, in plain language", async () => {
    apiRequest.mockResolvedValueOnce(fail(401, "INVALID_CREDENTIALS"));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin" resume={false} />);
    await submitCredentials(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /correo o la contraseña no son correctos/i,
    );
    expect(screen.getByLabelText(/contraseña/i)).toBeInTheDocument();
  });

  it("keeps digits only in the code field and enables the button at six", async () => {
    apiRequest.mockResolvedValueOnce(ok({ next: "twoFactor" }));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin" resume={false} />);
    await submitCredentials(user);
    const code = await screen.findByLabelText(/código de verificación/i);
    const button = screen.getByRole("button", { name: "Entrar" });
    expect(button).toBeDisabled();
    await user.type(code, "12a3-45 6");
    expect(code).toHaveValue("123456");
    expect(button).toBeEnabled();
  });

  it("shows a wrong code inline and clears the field for another try", async () => {
    apiRequest
      .mockResolvedValueOnce(ok({ next: "twoFactor" }))
      .mockResolvedValueOnce(fail(401, "TWO_FACTOR_INVALID_CODE"));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin" resume={false} />);
    await submitCredentials(user);
    const code = await screen.findByLabelText(/código de verificación/i);
    await user.type(code, "000000");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no es correcto/i);
    expect(code).toHaveValue("");
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes back to the first step with a notice when the pending login expired", async () => {
    apiRequest
      .mockResolvedValueOnce(ok({ next: "twoFactor" }))
      .mockResolvedValueOnce(fail(401, "PENDING_LOGIN_MISSING"));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin" resume={false} />);
    await submitCredentials(user);
    await user.type(await screen.findByLabelText(/código de verificación/i), "123456");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/vuelve a empezar/i);
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
  });

  it("enrolls: shows the QR and the manual key, then completes with the code", async () => {
    apiRequest
      .mockResolvedValueOnce(ok({ next: "twoFactorSetup" }))
      .mockResolvedValueOnce(
        ok({
          otpauthUrl: "otpauth://x",
          qrCodeDataUrl: "data:image/png;base64,AAAA",
          manualEntryKey: "JBSWY3DPEHPK3PXP",
        }),
      )
      .mockResolvedValueOnce(ok({ user: {} }));
    const user = userEvent.setup();
    render(<LoginFlow next="/admin" resume={false} />);
    await submitCredentials(user);

    expect(await screen.findByAltText(/código qr/i)).toHaveAttribute(
      "src",
      "data:image/png;base64,AAAA",
    );
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith("/auth/2fa/enroll/begin", { method: "POST" });

    await user.type(screen.getByLabelText(/código de verificación/i), "654321");
    await user.click(screen.getByRole("button", { name: "Activar y entrar" }));
    expect(apiRequest).toHaveBeenLastCalledWith("/auth/2fa/enroll/complete", {
      method: "POST",
      json: { code: "654321" },
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });

  it("tries a silent refresh first when sent here from a protected page", async () => {
    apiRequest.mockResolvedValueOnce(ok(null));
    render(<LoginFlow next="/admin/projects" resume />);
    expect(screen.getByRole("status", { name: /comprobando/i })).toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/projects"));
    expect(apiRequest).toHaveBeenCalledWith("/auth/refresh", { method: "POST" });
  });

  it("shows the form when the silent refresh fails, and never retries in a loop", async () => {
    apiRequest.mockResolvedValueOnce(fail(401, "UNAUTHENTICATED"));
    render(<LoginFlow next="/admin/projects" resume />);
    expect(await screen.findByRole("button", { name: "Continuar" })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("skips the silent refresh when the marker says it already ran", async () => {
    sessionStorage.setItem("chonna.admin.resume", "1");
    render(<LoginFlow next="/admin/projects" resume />);
    expect(await screen.findByRole("button", { name: "Continuar" })).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
