import { Router } from "express";
import * as settingsController from "../controllers/settings.controller.js";

/** Public settings: only what the site may show. */
const router = Router();

router.get("/public", settingsController.getPublicSettings);

export default router;
