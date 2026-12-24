import { describe, expect, it } from "vitest";
import { detectImageMime } from "../../src/utils/image-signature.js";

describe("detectImageMime", () => {
  it("recognizes JPEG, PNG and WEBP by their first bytes", () => {
    expect(detectImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
    expect(
      detectImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])),
    ).toBe("image/png");
    expect(detectImageMime(Buffer.from("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ", "latin1"))).toBe(
      "image/webp",
    );
  });

  it("rejects SVG, a WAV (RIFF but not WEBP), GIF and short buffers", () => {
    expect(
      detectImageMime(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")),
    ).toBeUndefined();
    expect(
      detectImageMime(Buffer.from("RIFF\u0000\u0000\u0000\u0000WAVEfmt ", "latin1")),
    ).toBeUndefined();
    expect(detectImageMime(Buffer.from("GIF89a"))).toBeUndefined();
    expect(detectImageMime(Buffer.from([0xff]))).toBeUndefined();
  });
});
