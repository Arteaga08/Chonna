import { Router } from "express";
import adminRoutes from "./admin/index.js";
import authRoutes from "./auth.routes.js";
import healthRoutes from "./health.routes.js";
import leadsRoutes from "./leads.routes.js";
import projectsRoutes from "./projects.routes.js";
import servicesRoutes from "./services.routes.js";
import settingsRoutes from "./settings.routes.js";

/** v1 router index. */
const v1Router = Router();

v1Router.use(healthRoutes);
v1Router.use("/auth", authRoutes);
v1Router.use("/leads", leadsRoutes);
v1Router.use("/projects", projectsRoutes);
v1Router.use("/services", servicesRoutes);
v1Router.use("/settings", settingsRoutes);
v1Router.use("/admin", adminRoutes);

export { v1Router };
