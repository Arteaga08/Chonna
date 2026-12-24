import { Router } from "express";
import * as mediaController from "../../controllers/media.controller.js";
import { mongoSanitize } from "../../middlewares/mongo-sanitize.js";
import { sanitizeInput } from "../../middlewares/sanitize-input.js";
import { uploadImageFile } from "../../middlewares/upload-image.js";
import { validate } from "../../middlewares/validate.js";
import { idParamSchema } from "../../validators/common.validator.js";
import { registerVideoSchema, uploadImageSchema } from "../../validators/media.validator.js";

/**
 * /admin/media. Multipart bodies are parsed after the global sanitizers ran, so the image route
 * re-applies them explicitly to the text fields (BACKEND_SECURITY §5).
 */
const router = Router();

router.post(
  "/images",
  uploadImageFile,
  mongoSanitize,
  sanitizeInput,
  validate(uploadImageSchema),
  mediaController.uploadImage,
);
router.post("/video-signature", mediaController.createVideoSignature);
router.post("/videos", validate(registerVideoSchema), mediaController.registerVideo);
router.delete("/:id", validate(idParamSchema, "params"), mediaController.remove);

export default router;
