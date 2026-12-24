import { describe, expect, it } from "vitest";
import { decodeXssEntities } from "./decode-xss-entities";

describe("decodeXssEntities", () => {
  it("restores the angle brackets the API's xss filter escaped", () => {
    expect(decodeXssEntities("a &lt; b &gt; c")).toBe("a < b > c");
  });

  it("does not decode anything else (no &amp;, quotes or numeric entities)", () => {
    expect(decodeXssEntities("&amp;lt; &quot; &#60;")).toBe("&amp;lt; &quot; &#60;");
  });

  it("does not double-decode", () => {
    expect(decodeXssEntities("&amp;lt;")).toBe("&amp;lt;");
  });

  it("returns an empty string for null or undefined", () => {
    expect(decodeXssEntities(null)).toBe("");
    expect(decodeXssEntities(undefined)).toBe("");
  });
});
