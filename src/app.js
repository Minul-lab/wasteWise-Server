import express from "express";
import cors from "cors";

import categoryRouter from "./modules/category/category.route.js";
import serviceAreaRouter from "./modules/serviceArea/serviceArea.route.js";
import { authenticate } from "./middlewares/auth.middleware.js";
import pickupRequestRouter from "./modules/pickupRequest/pickupRequest.route.js";
import recyclingRouter from "./modules/recycling/recycling.route.js";
import paymentRouter from "./modules/payment/payment.route.js";
import { webhook } from "./modules/payment/payment.controller.js";

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
  }),
);

// Stripe webhook MUST receive the raw request body.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  webhook,
);

// General JSON parser comes after the webhook route.
app.use(express.json());

app.get("/api/protected-test", authenticate, (req, res) => {
  res.status(200).json({
    message: "Authentication successful!",
    user: req.user,
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/v1/categories", categoryRouter);
app.use("/api/service-areas", serviceAreaRouter);
app.use("/api/pickup-requests", pickupRequestRouter);
app.use("/api/recycling", recyclingRouter);
app.use("/api/payments", paymentRouter);

export default app;
