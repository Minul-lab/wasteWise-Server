import { Router } from "express";
import * as recyclingController from "./recycling.controller.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";

const router = Router();

router.use(authenticate);

// Operator: create a recycling record
router.post(
  "/pickup/:pickupRequestId",
  requireRole("operator"),
  recyclingController.createRecord,
);

// Operator: process a recycling record
router.patch(
  "/:id/process",
  requireRole("operator"),
  recyclingController.processRecord,
);

// Admin: view all recycling records
router.get("/", requireRole("admin"), recyclingController.getAllRecords);

export default router;
