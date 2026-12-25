import { Router } from "express";
import * as categoryController from "./category.controller.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";

const router = Router();

// Public category routes
router.get("/", categoryController.getCategories);
router.get("/:id", categoryController.getCategory);

// Admin-only category routes
router.post(
  "/",
  authenticate,
  requireRole("admin"),
  categoryController.createCategory,
);

router.patch(
  "/:id",
  authenticate,
  requireRole("admin"),
  categoryController.updateCategory,
);

router.delete(
  "/:id",
  authenticate,
  requireRole("admin"),
  categoryController.deactivateCategory,
);

export default router;
