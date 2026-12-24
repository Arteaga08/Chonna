import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ErrorCode, MEDIA_LIMITS } from "@chonna/shared";
import { AppError } from "../utils/app-error.js";

/**
 * Multipart parser for one image in the `file` field, kept in memory (it goes to sharp, never to
 * disk). The size cap runs here, before anything reaches the provider; the real type is checked
 * later by magic bytes. `originalname` is never used.
 */
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MEDIA_LIMITS.imageMaxBytes, files: 1, fields: 5, fieldSize: 1024 },
}).single("file");

function uploadImageFile(req: Request, res: Response, next: NextFunction): void {
  parser(req, res, (error: unknown) => {
    if (error) {
      // Multer limits are mapped by the error handler; anything else here is a malformed or
      // truncated multipart body (busboy throws a plain Error), which is a client error.
      next(
        error instanceof multer.MulterError
          ? error
          : new AppError(
              "No pudimos leer el archivo enviado",
              400,
              undefined,
              ErrorCode.MEDIA_INVALID_FILE,
            ),
      );
      return;
    }
    if (!req.file) {
      next(
        new AppError(
          "Adjunta una imagen en el campo «file»",
          400,
          undefined,
          ErrorCode.MEDIA_INVALID_FILE,
        ),
      );
      return;
    }
    next();
  });
}

export { uploadImageFile };
