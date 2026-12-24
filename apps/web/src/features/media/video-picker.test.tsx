// @vitest-environment jsdom
import type { MediaRecord } from "@chonna/shared";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as ValidateFileModule from "./validate-file";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UploadVideoOptions, UploadVideoResult } from "./upload-video";

const uploadVideo =
  vi.fn<(file: File, options: UploadVideoOptions) => Promise<UploadVideoResult>>();
vi.mock("./upload-video", () => ({
  uploadVideo: (file: File, options: UploadVideoOptions) => uploadVideo(file, options),
}));
const readVideoDuration = vi.fn<(file: File) => Promise<number | null>>();
vi.mock("./validate-file", async (importOriginal) => ({
  ...(await importOriginal<typeof ValidateFileModule>()),
  readVideoDuration: (file: File) => readVideoDuration(file),
}));

import { VideoPicker } from "./video-picker";

const record = { id: "m1", url: "https://res.cloudinary.com/x/v.mp4" } as MediaRecord;
const pick = (file: File) =>
  userEvent
    .setup({ applyAccept: false })
    .upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
const video = (name = "reel.mp4") => new File(["v"], name, { type: "video/mp4" });

beforeEach(() => {
  uploadVideo.mockReset();
  readVideoDuration.mockReset().mockResolvedValue(30);
});

describe("VideoPicker", () => {
  it("rejects a video that is too long before uploading anything", async () => {
    readVideoDuration.mockResolvedValue(200);
    render(<VideoPicker onUploaded={vi.fn()} />);
    await pick(video());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El video dura 3:20; el máximo es 3:00.",
    );
    expect(uploadVideo).not.toHaveBeenCalled();
  });

  it("rejects an unsupported format before uploading", async () => {
    render(<VideoPicker onUploaded={vi.fn()} />);
    await pick(video("clip.avi"));
    expect(await screen.findByRole("alert")).toHaveTextContent("MP4, MOV o WEBM");
    expect(uploadVideo).not.toHaveBeenCalled();
  });

  it("shows progress, warns before leaving, and hands back the record", async () => {
    let finish: (result: UploadVideoResult) => void = () => {};
    let report: (percent: number) => void = () => {};
    uploadVideo.mockImplementation(
      (_file, options) =>
        new Promise((resolve) => {
          finish = resolve;
          report = options.onProgress;
        }),
    );
    const onUploaded = vi.fn();
    render(<VideoPicker onUploaded={onUploaded} />);
    await pick(video());

    const bar = await screen.findByRole("progressbar", { name: "Subiendo el video" });
    act(() => report(42));
    expect(bar).toHaveAttribute("aria-valuenow", "42");
    expect(screen.getByText(/42 %/)).toBeInTheDocument();

    const leave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(true);

    await act(async () => finish({ ok: true, record }));
    expect(onUploaded).toHaveBeenCalledWith(record);
    const after = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it("cancel aborts the upload and shows no error", async () => {
    uploadVideo.mockImplementation(
      (_file, options) =>
        new Promise((resolve) => {
          options.signal?.addEventListener("abort", () =>
            resolve({ ok: false, aborted: true, message: "Subida cancelada." }),
          );
        }),
    );
    const user = userEvent.setup();
    render(<VideoPicker onUploaded={vi.fn()} />);
    await pick(video());
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Subir video" })).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an upload failure inline", async () => {
    uploadVideo.mockResolvedValue({
      ok: false,
      aborted: false,
      message: "No pudimos subir el video. Intenta de nuevo.",
    });
    render(<VideoPicker onUploaded={vi.fn()} />);
    await pick(video());
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos subir el video");
  });
});
