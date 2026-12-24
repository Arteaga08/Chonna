import { Router } from "express";
import authRoutes from "./auth.routes.js";
import healthRoutes from "./health.routes.js";

/** v1 router index. Domain routers are mounted here as later milestones add them. */
const v1Router = Router();

v1Router.use(healthRoutes);
v1Router.use("/auth", authRoutes);

export { v1Router };
