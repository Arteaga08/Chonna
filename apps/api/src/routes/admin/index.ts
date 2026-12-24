import { Router } from "express";
import { UserRole } from "@chonna/shared";
import { protect } from "../../middlewares/protect.js";
import { restrictTo } from "../../middlewares/restrict-to.js";
import auditLogsRoutes from "./audit-logs.routes.js";
import leadsRoutes from "./leads.routes.js";
import mediaRoutes from "./media.routes.js";
import projectsRoutes from "./projects.routes.js";
import servicesRoutes from "./services.routes.js";
import settingsRoutes from "./settings.routes.js";

/**
 * /admin: every route behind auth + role. No rate limit here (BACKEND_SECURITY §7): the barrier is
 * the authenticated admin. Responses carry admin data, so they are never cached.
 */
const router = Router();

router.use(protect, restrictTo(UserRole.ADMIN));
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.use("/audit-logs", auditLogsRoutes);
router.use("/leads", leadsRoutes);
router.use("/media", mediaRoutes);
router.use("/projects", projectsRoutes);
router.use("/services", servicesRoutes);
router.use("/settings", settingsRoutes);

export default router;
