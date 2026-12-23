import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { mongoSanitize } from "../../src/middlewares/mongo-sanitize.js";
import { sanitizeInput } from "../../src/middlewares/sanitize-input.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";

afterEach(closeServedApps);

async function echoApi() {
  const app = express();
  app.use(express.json());
  app.use(mongoSanitize);
  app.use(sanitizeInput);
  app.post("/echo", (req, res) => {
    res.json({ body: req.body, query: req.query });
  });
  return serveApp(app);
}

describe("mongoSanitize", () => {
  it("drops $ and dotted keys, including inside nested arrays", async () => {
    const api = await echoApi();
    const response = await api
      .post("/echo")
      .send({ email: { $gt: "" }, "a.b": 1, items: [{ $ne: 1, ok: "yes" }] });

    expect(response.body.body.email).toEqual({});
    expect(response.body.body).not.toHaveProperty("a.b");
    expect(response.body.body.items).toEqual([{ ok: "yes" }]);
  });

  it("drops __proto__ keys", async () => {
    const api = await echoApi();
    const response = await api
      .post("/echo")
      .set("Content-Type", "application/json")
      .send('{"__proto__":{"admin":true},"name":"x"}');

    expect(response.body.body).toEqual({ name: "x" });
  });

  it("drops $-prefixed query keys and never yields operator objects", async () => {
    const api = await echoApi();
    const response = await api.post("/echo?$where=1&price[$gt]=1&ok=1").send({});

    // Express 5 uses the simple query parser: no nesting, so `price[$gt]` stays an inert flat string.
    expect(response.body.query).not.toHaveProperty("$where");
    expect(typeof response.body.query["price[$gt]"]).toBe("string");
    expect(response.body.query.ok).toBe("1");
  });
});

describe("sanitizeInput", () => {
  it("escapes scripts in strings, recursively", async () => {
    const api = await echoApi();
    const response = await api.post("/echo").send({
      name: "<script>alert(1)</script>",
      nested: [{ text: "<img src=x onerror=alert(1)>" }],
    });

    expect(response.body.body.name).not.toContain("<script>");
    expect(response.body.body.nested[0].text).not.toContain("onerror");
  });

  it("leaves credential fields untouched", async () => {
    const api = await echoApi();
    const response = await api.post("/echo").send({ password: "a<b>c&d" });

    expect(response.body.body.password).toBe("a<b>c&d");
  });
});
