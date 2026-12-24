import { Router } from "express";
import * as projectController from "../../controllers/project.controller.js";
import { validate } from "../../middlewares/validate.js";
import { idParamSchema } from "../../validators/common.validator.js";
import {
  adminProjectListQuerySchema,
  createProjectSchema,
  galleryItemParamsSchema,
  galleryItemSchema,
  reorderGallerySchema,
  updateProjectSchema,
} from "../../validators/project.validator.js";

/** /admin/projects: CRUD, publish/archive and the gallery. */
const router = Router();
const byId = validate(idParamSchema, "params");

router.get("/", validate(adminProjectListQuerySchema, "query"), projectController.listAdmin);
router.post("/", validate(createProjectSchema), projectController.create);
router.get("/:id", byId, projectController.getAdmin);
router.patch("/:id", byId, validate(updateProjectSchema), projectController.update);
router.delete("/:id", byId, projectController.remove);
router.post("/:id/publish", byId, projectController.publish);
router.post("/:id/archive", byId, projectController.archive);

router.post("/:id/gallery", byId, validate(galleryItemSchema), projectController.addGalleryItem);
router.patch(
  "/:id/gallery/order",
  byId,
  validate(reorderGallerySchema),
  projectController.reorderGallery,
);
router.delete(
  "/:id/gallery/:itemId",
  validate(galleryItemParamsSchema, "params"),
  projectController.removeGalleryItem,
);

export default router;
