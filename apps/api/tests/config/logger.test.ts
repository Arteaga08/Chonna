import { describe, expect, it } from "vitest";
import { redact } from "../../src/config/logger.js";

describe("logger redaction", () => {
  it("covers every auth secret that could end up in a log object", () => {
    for (const path of [
      "*.password",
      "*.token",
      "*.refreshToken",
      "*.accessToken",
      "*.code",
      "*.pendingToken",
      "*.tokenHash",
      "*.manualEntryKey",
      "*.otpauthUrl",
      "*.qrCodeDataUrl",
      "*.email",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
    ]) {
      expect(redact.paths).toContain(path);
    }
  });
});
