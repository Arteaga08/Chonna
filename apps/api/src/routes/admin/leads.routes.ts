import { Router } from "express";
import * as leadController from "../../controllers/lead.controller.js";
import { validate } from "../../middlewares/validate.js";
import { idParamSchema } from "../../validators/common.validator.js";
import { leadListQuerySchema, updateLeadStatusSchema } from "../../validators/lead.validator.js";

/** /admin/leads: inbox, detail and status changes. */
const router = Router();
const byId = validate(idParamSchema, "params");

router.get("/", validate(leadListQuerySchema, "query"), leadController.list);
router.get("/:id", byId, leadController.get);
router.patch("/:id/status", byId, validate(updateLeadStatusSchema), leadController.updateStatus);

export default router;
