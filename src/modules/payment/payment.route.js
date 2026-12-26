import { Router } from "express";
import * as paymentController from "./payment.controller.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";

const router = Router();

router.post(
  "/checkout/:pickupRequestId",
  authenticate,
  requireRole("customer"),
  paymentController.checkout,
);

router.get(
  "/:pickupRequestId",
  authenticate,
  requireRole("customer"),
  paymentController.getPayment,
);

export default router;
