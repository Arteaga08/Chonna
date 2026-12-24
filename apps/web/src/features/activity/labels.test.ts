import { AdminAction, AuditModule, AuthAction } from "@chonna/shared";
import { describe, expect, it } from "vitest";
import { ACTION_LABELS, describeMetadata, MODULE_LABELS } from "./labels";

describe("activity labels", () => {
  it("has a Spanish label for every audit action in the shared contract", () => {
    for (const action of [...Object.values(AuthAction), ...Object.values(AdminAction)]) {
      expect(ACTION_LABELS[action], action).toBeTruthy();
    }
  });

  it("has a Spanish label for every module", () => {
    for (const name of Object.values(AuditModule)) expect(MODULE_LABELS[name], name).toBeTruthy();
  });

  it("never leaves a raw SCREAMING_CASE code as a label", () => {
    for (const label of Object.values(ACTION_LABELS)) expect(label).not.toMatch(/^[A-Z_]+$/);
  });
});

describe("describeMetadata", () => {
  it("describes a lead status change with the Spanish status names", () => {
    expect(describeMetadata("LEAD_STATUS_CHANGED", { from: "new", to: "contacted" })).toBe(
      "Nuevo → Contactado",
    );
  });

  it("describes a settings change with the fields touched (never values)", () => {
    expect(
      describeMetadata("SETTINGS_SECTION_UPDATED", {
        section: "contact",
        fields: "whatsapp,email",
      }),
    ).toBe("Contacto: whatsapp, email");
  });

  it("describes uploads", () => {
    expect(describeMetadata("MEDIA_UPLOADED", { resourceType: "image", folder: "projects" })).toBe(
      "Imagen · proyectos",
    );
    expect(describeMetadata("MEDIA_UPLOADED", { resourceType: "video" })).toBe("Video");
  });

  it("describes the login method", () => {
    expect(describeMetadata("LOGIN_SUCCEEDED", { via: "twoFactor" })).toBe(
      "Con verificación en dos pasos",
    );
    expect(describeMetadata("TWO_FACTOR_ENABLED", { via: "enrollment" })).toBe("Al activar el 2FA");
  });

  it("describes the admin seed outcome", () => {
    expect(describeMetadata("ADMIN_SEEDED", { outcome: "created" })).toBe("Cuenta nueva");
    expect(describeMetadata("ADMIN_SEEDED", { outcome: "updated" })).toBe("Cuenta actualizada");
  });

  it("returns an empty string when there is nothing to say", () => {
    expect(describeMetadata("LOGOUT", null)).toBe("");
    expect(describeMetadata("LOGOUT", {})).toBe("");
  });

  it("falls back to a readable key: value list for unknown metadata", () => {
    expect(describeMetadata("SERVICE_UPDATED", { foo: "bar", n: 2 })).toBe("foo: bar · n: 2");
  });
});
