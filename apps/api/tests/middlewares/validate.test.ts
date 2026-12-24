import express from "express";
import Joi from "joi";
import { afterEach, describe, expect, it } from "vitest";
import { errorHandler } from "../../src/middlewares/error-handler.js";
import { validate } from "../../src/middlewares/validate.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";

afterEach(closeServedApps);

const schema = Joi.object({
  name: Joi.string().trim().max(5).required().label("El nombre"),
});

async function api() {
  const app = express();
  app.use(express.json());
  app.post("/x", validate(schema), (req, res) => {
    res.json({ body: req.body });
  });
  app.get(
    "/q",
    validate(Joi.object({ page: Joi.number().integer().min(1).default(1) }), "query"),
    (req, res) => {
      res.json({ query: req.query });
    },
  );
  app.use(errorHandler);
  return serveApp(app);
}

describe("validate", () => {
  it("strips unknown fields and trims (no mass assignment)", async () => {
    const response = await (await api()).post("/x").send({ name: "  Ana ", role: "admin" });
    expect(response.status).toBe(200);
    expect(response.body.body).toEqual({ name: "Ana" });
  });

  it("answers 400 VALIDATION_FAILED with Spanish per-field messages", async () => {
    const response = await (await api()).post("/x").send({ name: "demasiado largo" });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
    expect(response.body.errors.name).toBe("El nombre no puede tener más de 5 caracteres");
  });

  it("treats a missing body as 400, never 500", async () => {
    const response = await (await api()).post("/x");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
    expect(response.body.errors.name).toBe("El nombre es obligatorio");
  });

  it("answers 400 for malformed JSON", async () => {
    const response = await (
      await api()
    )
      .post("/x")
      .set("content-type", "application/json")
      .send("{not json");
    expect(response.status).toBe(400);
  });

  it("applies the validated query value", async () => {
    const response = await (await api()).get("/q?page=3&junk=1");
    expect(response.body.query).toEqual({ page: 3 });
  });
});
