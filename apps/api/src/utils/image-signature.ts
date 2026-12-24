/**
 * Detects the real type of an image from its first bytes (magic bytes), never from the file name or
 * the declared Content-Type: the client controls both and they prove nothing about the content.
 * Closed list by design: JPEG, PNG and WEBP. SVG is left out on purpose (it is executable markup).
 */

type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

const ALLOWED_IMAGE_MIMES: readonly AllowedImageMime[] = ["image/jpeg", "image/png", "image/webp"];

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function matchesSignature(buffer: Buffer, signature: number[], offset = 0): boolean {
  if (buffer.length < offset + signature.length) return false;
  return signature.every((byte, index) => buffer[offset + index] === byte);
}

/** WEBP is a RIFF container: "RIFF" alone is not enough (a .wav starts the same), so bytes 8..11 must read "WEBP". */
function isWebp(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  const riff = buffer.toString("ascii", 0, 4);
  const webp = buffer.toString("ascii", 8, 12);
  return riff === "RIFF" && webp === "WEBP";
}

function detectImageMime(buffer: Buffer): AllowedImageMime | undefined {
  if (matchesSignature(buffer, JPEG_SIGNATURE)) return "image/jpeg";
  if (matchesSignature(buffer, PNG_SIGNATURE)) return "image/png";
  if (isWebp(buffer)) return "image/webp";
  return undefined;
}

export { detectImageMime, ALLOWED_IMAGE_MIMES };
export type { AllowedImageMime };
