import { describe, expect, it } from "vitest";
import { formatBytes, formatDateTime, formatDuration } from "./format";

describe("format", () => {
  it("formats dates in Mexico City time, in Spanish", () => {
    // 2026-12-23T03:30:00Z is still the 22nd at 21:30 in Mexico City (UTC-6, no DST in winter).
    expect(formatDateTime("2026-12-23T03:30:00.000Z")).toBe("22 dic 2026, 9:30 p.m.");
  });

  it("returns an em dash for missing or invalid dates", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime("nope")).toBe("—");
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB");
  });

  it("formats durations as m:ss", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(9.4)).toBe("0:09");
  });
});
