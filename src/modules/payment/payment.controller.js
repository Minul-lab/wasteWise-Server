import Stripe from "stripe";
import {
  createCheckoutSession,
  getCustomerPayment,
  processStripeEvent,
  PaymentError,
} from "./payment.service.js";

function handleError(res, error) {
  if (error instanceof PaymentError) {
    return res.status(error.status).json({
      message: error.message,
    });
  }

  console.error("Payment error:", error);

  return res.status(500).json({
    message: "Payment operation failed.",
  });
}

export async function checkout(req, res) {
  try {
    const result = await createCheckoutSession(
      req.params.pickupRequestId,
      req.user.id,
      req.user.email,
    );

    return res.status(200).json({
      message: "Checkout session created successfully.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function getPayment(req, res) {
  try {
    const result = await getCustomerPayment(
      req.params.pickupRequestId,
      req.user.id,
    );

    return res.status(200).json({
      message: "Payment information retrieved successfully.",
      data: result,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

export async function webhook(req, res) {
  const signature = req.headers["stripe-signature"];

  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(400).json({
      message: "Stripe webhook signature or secret is missing.",
    });
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    const event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );

    const result = await processStripeEvent(event);

    return res.status(200).json(result);
  } catch (error) {
    console.error("Stripe webhook error:", error.message);

    return res.status(400).json({
      message: "Webhook verification or processing failed.",
    });
  }
}

