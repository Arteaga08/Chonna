import type { NextFunction, Request, Response } from "express";
import type { ObjectSchema } from "joi";
import { ErrorCode } from "@chonna/shared";
import { AppError } from "../utils/app-error.js";
import { replaceRequestQuery } from "../utils/replace-request-query.js";
import { joiValidationOptions } from "../validators/joi-messages.js";

type ValidationSource = "body" | "params" | "query";

/**
 * Joi validation middleware. `stripUnknown` drops every undeclared field, so a payload can never
 * smuggle `role` or similar (mass assignment). A missing body is validated as `{}`: the client gets
 * per-field messages and a 400, never a 500.
 *
 * `req.query` is a getter in Express 5, so the validated value is installed with
 * `replaceRequestQuery`.
 */
function validate(schema: ObjectSchema, source: ValidationSource = "body") {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const input = (req[source] as unknown) ?? {};
    const { error, value } = schema.validate(input, joiValidationOptions);

    if (error) {
      const errors: Record<string, string> = {};
      for (const detail of error.details) {
        const field = detail.path.join(".") || "valor";
        errors[field] ??= detail.message;
      }
      next(new AppError("Revisa los datos enviados", 400, errors, ErrorCode.VALIDATION_FAILED));
      return;
    }

    if (source === "query") {
      replaceRequestQuery(req, value);
    } else {
      req[source] = value;
    }
    next();
  };
}

export { validate };
