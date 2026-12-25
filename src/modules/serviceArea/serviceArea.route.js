import { Router } from "express";
import * as serviceAreaController from "./serviceArea.controller.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";

const router = Router();

// Public routes
router.get("/", serviceAreaController.getServiceAreas);
router.get("/:id", serviceAreaController.getServiceArea);

// Admin-only routes
router.post(
  "/",
  authenticate,
  requireRole("admin"),
  serviceAreaController.createServiceArea,
);

router.patch(
  "/:id",
  authenticate,
  requireRole("admin"),
  serviceAreaController.updateServiceArea,
);

router.delete(
  "/:id",
  authenticate,
  requireRole("admin"),
  serviceAreaController.deactivateServiceArea,
);

export default router;
