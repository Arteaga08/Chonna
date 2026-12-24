import type { ContactSettings } from "@chonna/shared";
import { describe, expect, it } from "vitest";
import { buildContactPatch, toFormValues } from "./contact-diff";

const stored: ContactSettings = {
  whatsapp: "526181234567",
  email: "hola@chonna.mx",
  instagram: "https://instagram.com/chonna.ec",
  tiktok: null,
  facebook: null,
  linkedin: null,
};

describe("toFormValues", () => {
  it("turns null into an empty string for the inputs", () => {
    expect(toFormValues(stored).tiktok).toBe("");
    expect(toFormValues(stored).email).toBe("hola@chonna.mx");
  });
});

describe("buildContactPatch", () => {
  it("is empty when nothing changed (ignoring surrounding spaces)", () => {
    const values = { ...toFormValues(stored), email: "  hola@chonna.mx " };
    expect(buildContactPatch(stored, values)).toEqual({});
  });

  it("sends only the fields that changed", () => {
    const values = { ...toFormValues(stored), tiktok: "https://tiktok.com/@chonna.ec" };
    expect(buildContactPatch(stored, values)).toEqual({ tiktok: "https://tiktok.com/@chonna.ec" });
  });

  it("clears a field with null when the person empties it", () => {
    const values = { ...toFormValues(stored), instagram: "   " };
    expect(buildContactPatch(stored, values)).toEqual({ instagram: null });
  });

  it("does not send a clear for a field that was already empty", () => {
    const values = { ...toFormValues(stored), facebook: "" };
    expect(buildContactPatch(stored, values)).toEqual({});
  });
});
