import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { protect } from "../middlewares/protect.js";
import {
  loginAccountRateLimiter,
  loginEmailCeilingRateLimiter,
  loginRateLimiter,
  twoFactorRateLimiter,
} from "../middlewares/rate-limit.js";
import { validate } from "../middlewares/validate.js";
import { loginSchema, twoFactorCodeSchema } from "../validators/auth.validator.js";

/**
 * /api/v1/auth. Rate limiters are dedicated per sensitive action (BACKEND_SECURITY §7). Login runs
 * its limiters BEFORE validation so malformed bodies spend quota too.
 */
const router = Router();

// Enrollment returns the TOTP secret and QR, and /me returns user data: none of it may be cached.
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.post(
  "/login",
  loginRateLimiter,
  loginAccountRateLimiter,
  loginEmailCeilingRateLimiter,
  validate(loginSchema),
  authController.login,
);
router.post(
  "/2fa/verify",
  twoFactorRateLimiter,
  validate(twoFactorCodeSchema),
  authController.verifyTwoFactor,
);
router.post("/2fa/enroll/begin", twoFactorRateLimiter, authController.beginTwoFactorEnrollment);
router.post(
  "/2fa/enroll/complete",
  twoFactorRateLimiter,
  validate(twoFactorCodeSchema),
  authController.completeTwoFactorEnrollment,
);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.post("/logout-all", protect, authController.logoutAll);
router.get("/me", protect, authController.me);

export default router;
