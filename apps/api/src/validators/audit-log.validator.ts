import Joi from "joi";
import { AdminAction, AuditModule, AuthAction } from "@chonna/shared";
import { dateRangeFields, limitField, objectId, pageField } from "./common.validator.js";

const auditLogListQuerySchema = Joi.object({
  page: pageField,
  limit: limitField(100, 20),
  module: Joi.string()
    .valid(...Object.values(AuditModule))
    .label("El módulo"),
  action: Joi.string()
    .valid(...Object.values(AuthAction), ...Object.values(AdminAction))
    .label("La acción"),
  actorId: objectId.label("El usuario"),
  ...dateRangeFields(),
});

export { auditLogListQuerySchema };
