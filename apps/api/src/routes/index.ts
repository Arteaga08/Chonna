import { Router } from "express";
import healthRoutes from "./health.routes.js";

/** v1 router index. Domain routers are mounted here as later milestones add them. */
const v1Router = Router();

v1Router.use(healthRoutes);

export { v1Router };
