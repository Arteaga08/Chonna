import { Router } from "express";
import * as serviceController from "../controllers/service.controller.js";
import { validate } from "../middlewares/validate.js";
import { slugParamSchema } from "../validators/common.validator.js";

/** Public services: active only. */
const router = Router();

router.get("/", serviceController.listPublic);
router.get("/:slug", validate(slugParamSchema, "params"), serviceController.getPublic);

export default router;
