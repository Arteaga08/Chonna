import type { ErrorCode } from "@chonna/shared";

/** Operational error with an explicit HTTP status; the global errorHandler tells it apart from bugs. */
class AppError extends Error {
  readonly statusCode: number;
  readonly isOperational = true;
  readonly errors: Record<string, string> | undefined;
  readonly code: ErrorCode | undefined;

  constructor(
    message: string,
    statusCode: number,
    errors?: Record<string, string>,
    code?: ErrorCode,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }
}

export { AppError };
