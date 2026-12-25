import { Router } from "express";
import * as pickupRequestController from "./pickupRequest.controller.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";

const router = Router();

// All pickup request endpoints require authentication.
router.use(authenticate);

// Customer endpoints
router.post(
  "/",
  requireRole("customer"),
  pickupRequestController.createPickupRequest,
);

router.get(
  "/my",
  requireRole("customer"),
  pickupRequestController.getCustomerPickupRequests,
);

router.patch(
  "/:id/cancel",
  requireRole("customer"),
  pickupRequestController.cancelPickupRequest,
);

// Admin endpoint
router.get(
  "/",
  requireRole("admin"),
  pickupRequestController.getPickupRequests,
);

// Customer and Admin can view individual requests.
// Ownership is enforced in the service.

// Operator endpoints
router.get(
  "/assigned",
  requireRole("operator"),
  pickupRequestController.getAssignedPickupRequests,
);

router.patch(
  "/:id/schedule",
  requireRole("operator"),
  pickupRequestController.schedulePickup,
);

router.patch(
  "/:id/collect",
  requireRole("operator"),
  pickupRequestController.recordCollection,
);

router.get(
  "/:id",
  requireRole("customer", "admin"),
  pickupRequestController.getPickupRequestById,
);
router.patch(
  "/:id/approve",
  requireRole("admin"),
  pickupRequestController.approvePickupRequest,
);

router.patch(
  "/:id/reject",
  requireRole("admin"),
  pickupRequestController.rejectPickupRequest,
);

router.patch(
  "/:id/assign-operator",
  requireRole("admin"),
  pickupRequestController.assignPickupOperator,
);

export default router;
