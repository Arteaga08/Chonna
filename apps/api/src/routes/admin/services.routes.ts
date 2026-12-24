import { Router } from "express";
import Joi from "joi";
import * as serviceController from "../../controllers/service.controller.js";
import { validate } from "../../middlewares/validate.js";
import { idParamSchema, limitField, pageField } from "../../validators/common.validator.js";
import {
  createServiceSchema,
  reorderServicesSchema,
  updateServiceSchema,
} from "../../validators/service.validator.js";

/** /admin/services. `/order` is declared before `/:id` so it is never read as an id. */
const router = Router();

const listQuerySchema = Joi.object({ page: pageField, limit: limitField(100, 50) });

router.get("/", validate(listQuerySchema, "query"), serviceController.listAdmin);
router.post("/", validate(createServiceSchema), serviceController.create);
router.patch("/order", validate(reorderServicesSchema), serviceController.reorder);
router.get("/:id", validate(idParamSchema, "params"), serviceController.getAdmin);
router.patch(
  "/:id",
  validate(idParamSchema, "params"),
  validate(updateServiceSchema),
  serviceController.update,
);
router.delete("/:id", validate(idParamSchema, "params"), serviceController.remove);

export default router;
