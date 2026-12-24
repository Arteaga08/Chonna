import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import multer from "multer";
import { afterEach, describe, expect, it } from "vitest";
import { errorHandler } from "../../src/middlewares/error-handler.js";
import { AppError } from "../../src/utils/app-error.js";
import { closeServedApps, serveApp } from "../helpers/serve-app.js";

afterEach(closeServedApps);

async function apiThrowing(error: unknown) {
  const app = express();
  app.get("/boom", () => {
    throw error;
  });
  app.use(errorHandler);
  return serveApp(app);
}

describe("errorHandler", () => {
  it("passes an AppError through with its status, message and field errors", async () => {
    const api = await apiThrowing(new AppError("Datos inválidos", 422, { name: "Requerido" }));
    const response = await api.get("/boom");

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      status: "fail",
      message: "Datos inválidos",
      errors: { name: "Requerido" },
    });
  });

  it("maps a Multer file-size error to 413 MEDIA_TOO_LARGE in Spanish", async () => {
    const api = await apiThrowing(new multer.MulterError("LIMIT_FILE_SIZE", "file"));
    const response = await api.get("/boom");
    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ code: "MEDIA_TOO_LARGE" });
    expect(response.body.message).toMatch(/10 MB/);
  });

  it("maps other Multer errors to 400 MEDIA_INVALID_FILE", async () => {
    const api = await apiThrowing(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "other"));
    const response = await api.get("/boom");
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "MEDIA_INVALID_FILE" });
  });

  it("maps a Mongoose CastError to 400", async () => {
    const cast = new mongoose.Error.CastError("ObjectId", "xyz", "_id");
    const response = await (await apiThrowing(cast)).get("/boom");
    expect(response.status).toBe(400);
  });

  it("maps a Mongoose ValidationError to 400 with field errors", async () => {
    const validation = new mongoose.Error.ValidationError();
    validation.addError("title", new mongoose.Error.ValidatorError({ message: "Falta título" }));
    const response = await (await apiThrowing(validation)).get("/boom");

    expect(response.status).toBe(400);
    expect(response.body.errors.title).toBe("Falta título");
  });

  it("maps a duplicate key error to 409", async () => {
    const duplicate = Object.assign(new Error("E11000"), { code: 11000, keyValue: { slug: "x" } });
    const response = await (await apiThrowing(duplicate)).get("/boom");

    expect(response.status).toBe(409);
    expect(response.body.message).toContain("slug");
  });

  it("maps an unexpected error to a generic 500 status 'error'", async () => {
    const response = await (await apiThrowing(new Error("secret internals"))).get("/boom");

    expect(response.status).toBe(500);
    expect(response.body.status).toBe("error");
  });

  it("maps an expired JWT to 401 SESSION_EXPIRED", async () => {
    const expired = new jwt.TokenExpiredError("jwt expired", new Date());
    const response = await (await apiThrowing(expired)).get("/boom");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("SESSION_EXPIRED");
  });

  it("maps an invalid JWT to 401 UNAUTHENTICATED without leaking details", async () => {
    const invalid = new jwt.JsonWebTokenError("invalid signature");
    const response = await (await apiThrowing(invalid)).get("/boom");
    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
    expect(response.body.message).toBe("No autenticado");
  });
});
