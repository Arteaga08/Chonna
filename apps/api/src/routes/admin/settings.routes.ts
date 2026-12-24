import { Router } from "express";
import * as settingsController from "../../controllers/settings.controller.js";
import { validate } from "../../middlewares/validate.js";
import { contactSettingsSchema } from "../../validators/settings.validator.js";

/** /admin/settings: one write endpoint per section. */
const router = Router();

router.get("/", settingsController.getSettings);
router.patch("/contact", validate(contactSettingsSchema), settingsController.updateContactSettings);

export default router;
