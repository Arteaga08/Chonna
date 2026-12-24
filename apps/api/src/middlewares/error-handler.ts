import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ErrorCode } from "@chonna/shared";
import mongoose from "mongoose";
import multer from "multer";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/app-error.js";

interface MongoDuplicateKeyError extends Error {
  code: number;
  keyValue?: Record<string, unknown>;
}

interface BodyParserError extends Error {
  type: string;
}

function isDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === 11000
  );
}

function isBodyParserError(error: unknown): error is BodyParserError {
  return error instanceof Error && typeof (error as { type?: unknown }).type === "string";
}

/** Normalizes known library errors into an operational AppError. */
function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (isBodyParserError(error)) {
    if (error.type === "entity.parse.failed") {
      return new AppError("El cuerpo de la solicitud no es un JSON válido", 400);
    }
    if (error.type === "entity.too.large") {
      return new AppError("El cuerpo de la solicitud es demasiado grande", 413);
    }
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return new AppError(
        "El archivo pesa demasiado (máximo 10 MB)",
        413,
        undefined,
        ErrorCode.MEDIA_TOO_LARGE,
      );
    }
    if (error.code === "LIMIT_UNEXPECTED_FILE" || error.code === "LIMIT_FILE_COUNT") {
      return new AppError(
        "Envía un solo archivo en el campo «file»",
        400,
        undefined,
        ErrorCode.MEDIA_INVALID_FILE,
      );
    }
    return new AppError(
      "No pudimos leer el archivo enviado",
      400,
      undefined,
      ErrorCode.MEDIA_INVALID_FILE,
    );
  }

  if (error instanceof jwt.TokenExpiredError) {
    return new AppError(
      "Tu sesión expiró, inicia sesión de nuevo",
      401,
      undefined,
      ErrorCode.SESSION_EXPIRED,
    );
  }

  if (error instanceof jwt.JsonWebTokenError) {
    return new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const errors: Record<string, string> = {};
    for (const [field, err] of Object.entries(error.errors)) errors[field] = err.message;
    return new AppError("Datos inválidos", 400, errors);
  }

  if (error instanceof mongoose.Error.CastError) {
    return new AppError("Identificador inválido", 400);
  }

  if (isDuplicateKeyError(error)) {
    const field = Object.keys(error.keyValue ?? {})[0] ?? "campo";
    return new AppError(`Ya existe un registro con ese ${field}`, 409);
  }

  return new AppError("Algo salió mal", 500);
}

/** Global error handler (4 args). Never leaks stack traces or internals in production. */
function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  const normalized = normalizeError(error);

  if (!(error instanceof AppError)) {
    const level = normalized.statusCode >= 500 ? "error" : "warn";
    logger[level]({ err: error, path: req.originalUrl }, "Error no operacional");
  }

  const message =
    normalized.statusCode >= 500 && env.isProduction ? "Algo salió mal" : normalized.message;

  res.status(normalized.statusCode).json({
    status: normalized.statusCode >= 500 ? "error" : "fail",
    message,
    ...(normalized.code ? { code: normalized.code } : {}),
    ...(normalized.errors ? { errors: normalized.errors } : {}),
    ...(env.isDevelopment && error instanceof Error ? { stack: error.stack } : {}),
  });
}

export { errorHandler };
