import { Router } from "express";
import * as leadController from "../controllers/lead.controller.js";
import { leadRateLimiter } from "../middlewares/rate-limit.js";
import { validate } from "../middlewares/validate.js";
import { createLeadSchema } from "../validators/lead.validator.js";

/**
 * Public contact form. The limiter runs before validation so malformed or honeypot submissions
 * spend quota too.
 */
const router = Router();

router.post("/", leadRateLimiter, validate(createLeadSchema), leadController.create);

export default router;
