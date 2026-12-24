import { Router } from "express";
import * as projectController from "../controllers/project.controller.js";
import { validate } from "../middlewares/validate.js";
import { slugParamSchema } from "../validators/common.validator.js";
import { publicProjectListQuerySchema } from "../validators/project.validator.js";

/** Public portfolio: published projects only. */
const router = Router();

router.get("/", validate(publicProjectListQuerySchema, "query"), projectController.listPublic);
router.get("/:slug", validate(slugParamSchema, "params"), projectController.getPublic);

export default router;
