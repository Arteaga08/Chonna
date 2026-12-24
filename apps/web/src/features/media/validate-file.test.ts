import { describe, expect, it } from "vitest";
import { validateImageFile, validateVideoFile } from "./validate-file";

function file(name: string, type: string, size: number): File {
  const blob = new File(["x"], name, { type });
  Object.defineProperty(blob, "size", { value: size });
  return blob;
}
const MB = 1024 * 1024;

describe("validateImageFile", () => {
  it("accepts JPG, PNG and WEBP within the limit", () => {
    expect(validateImageFile(file("a.jpg", "image/jpeg", 2 * MB))).toBeNull();
    expect(validateImageFile(file("a.png", "image/png", 10 * MB))).toBeNull();
    expect(validateImageFile(file("a.webp", "image/webp", 1))).toBeNull();
  });

  it("rejects other types in plain words", () => {
    expect(validateImageFile(file("a.gif", "image/gif", MB))).toBe(
      "Usa una imagen JPG, PNG o WEBP.",
    );
    expect(validateImageFile(file("a.pdf", "application/pdf", MB))).toBe(
      "Usa una imagen JPG, PNG o WEBP.",
    );
  });

  it("rejects files over 10 MB and shows the real size", () => {
    expect(validateImageFile(file("a.jpg", "image/jpeg", 12.5 * MB))).toBe(
      "La imagen pesa 12.5 MB; el máximo es 10 MB.",
    );
  });

  it("rejects empty files", () => {
    expect(validateImageFile(file("a.jpg", "image/jpeg", 0))).toBe("El archivo está vacío.");
  });
});

describe("validateVideoFile", () => {
  it("accepts MP4, MOV and WEBM within weight and duration", () => {
    expect(validateVideoFile(file("a.mp4", "video/mp4", 50 * MB), 90)).toBeNull();
    expect(validateVideoFile(file("a.MOV", "video/quicktime", MB), 10)).toBeNull();
    expect(validateVideoFile(file("a.webm", "video/webm", MB), 180)).toBeNull();
  });

  it("rejects other formats by extension", () => {
    expect(validateVideoFile(file("a.avi", "video/x-msvideo", MB), 10)).toBe(
      "El video debe ser MP4, MOV o WEBM.",
    );
    expect(validateVideoFile(file("sin-extension", "video/mp4", MB), 10)).toBe(
      "El video debe ser MP4, MOV o WEBM.",
    );
  });

  it("rejects videos over 100 MB", () => {
    expect(validateVideoFile(file("a.mp4", "video/mp4", 140 * MB), 10)).toBe(
      "El video pesa 140 MB; el máximo es 100 MB.",
    );
  });

  it("rejects videos longer than 3 minutes and shows the real length", () => {
    expect(validateVideoFile(file("a.mp4", "video/mp4", MB), 200)).toBe(
      "El video dura 3:20; el máximo es 3:00.",
    );
  });

  it("lets the server decide when the duration could not be read", () => {
    expect(validateVideoFile(file("a.mov", "video/quicktime", MB), null)).toBeNull();
  });
});
