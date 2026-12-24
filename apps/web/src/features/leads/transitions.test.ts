import { describe, expect, it } from "vitest";
import { LeadStatus } from "@chonna/shared";
import { nextLeadTransition } from "./transitions";

describe("nextLeadTransition", () => {
  it("offers exactly the valid move for each status", () => {
    expect(nextLeadTransition(LeadStatus.NEW)).toEqual({
      to: LeadStatus.CONTACTED,
      label: "Marcar como contactado",
    });
    expect(nextLeadTransition(LeadStatus.CONTACTED)).toEqual({
      to: LeadStatus.ARCHIVED,
      label: "Archivar",
    });
    expect(nextLeadTransition(LeadStatus.ARCHIVED)).toEqual({
      to: LeadStatus.NEW,
      label: "Reabrir",
    });
  });
});
