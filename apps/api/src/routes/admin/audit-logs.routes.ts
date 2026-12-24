import { Router } from "express";
import * as auditLogController from "../../controllers/audit-log.controller.js";
import { validate } from "../../middlewares/validate.js";
import { auditLogListQuerySchema } from "../../validators/audit-log.validator.js";

/** /admin/audit-logs: read-only activity view. */
const router = Router();

router.get("/", validate(auditLogListQuerySchema, "query"), auditLogController.list);

export default router;
