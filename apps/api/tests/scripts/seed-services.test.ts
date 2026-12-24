import { describe, expect, it } from "vitest";
import { Service } from "../../src/models/service.model.js";
import { DEFAULT_SERVICES, seedServices } from "../../src/scripts/seed-services.js";

describe("seedServices", () => {
  it("creates the five agency services in order", async () => {
    const result = await seedServices();
    expect(result).toEqual({ created: 5, existing: 0 });
    const services = await Service.find().sort({ order: 1 }).lean();
    expect(services.map((s) => s.slug)).toEqual([
      "marketing",
      "campanas-ugc",
      "branding",
      "manejo-de-redes-sociales",
      "desarrollo-web",
    ]);
    expect(services.every((s) => s.isActive)).toBe(true);
    expect(DEFAULT_SERVICES).toHaveLength(5);
  });

  it("is idempotent and never overwrites panel edits", async () => {
    await seedServices();
    await Service.updateOne({ slug: "branding" }, { $set: { name: "Branding editado", order: 9 } });

    const second = await seedServices();
    expect(second).toEqual({ created: 0, existing: 5 });
    expect(await Service.countDocuments()).toBe(5);
    const branding = await Service.findOne({ slug: "branding" }).lean();
    expect(branding).toMatchObject({ name: "Branding editado", order: 9 });
  });
});
