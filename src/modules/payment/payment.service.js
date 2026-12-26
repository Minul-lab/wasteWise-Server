import mongoose from "mongoose";
import Stripe from "stripe";
import PickupRequest from "../pickupRequest/pickupRequest.model.js";
import PaymentTransaction from "./paymentTransaction.model.js";

let stripe;

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  if (!stripe) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  }

  return stripe;
}

export class PaymentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getUsdAmountMinor(finalFee) {
  if (
    typeof finalFee !== "number" ||
    !Number.isFinite(finalFee) ||
    finalFee <= 0
  ) {
    throw new RangeError("Final fee must be a positive finite number.");
  }

  const amountMinor = Math.round(finalFee * 100);
  const tolerance = Number.EPSILON * Math.max(1, finalFee) * 4;

  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor < 1 ||
    Math.abs(finalFee - amountMinor / 100) > tolerance
  ) {
    throw new RangeError(
      "Final fee must fit a whole number of USD minor units.",
    );
  }

  return amountMinor;
}

// Create Stripe Checkout Session
export async function createCheckoutSession(
  pickupRequestId,
  customerId,
  email,
) {
  if (!mongoose.isObjectIdOrHexString(pickupRequestId)) {
    throw new PaymentError(400, "Invalid pickup request ID.");
  }

  const pickup = await PickupRequest.findOne({
    _id: pickupRequestId,
    customerId,
  });

  if (!pickup) {
    throw new PaymentError(404, "Pickup request not found.");
  }

  if (pickup.status !== "AWAITING_PAYMENT") {
    throw new PaymentError(409, "This pickup request is not awaiting payment.");
  }

  if (pickup.paymentStatus === "PAID") {
    throw new PaymentError(409, "This pickup request has already been paid.");
  }

  let amountMinor;

  try {
    amountMinor = getUsdAmountMinor(pickup.finalFee);
  } catch (error) {
    throw new PaymentError(400, error.message);
  }

  const transaction = await PaymentTransaction.create({
    pickupRequest: pickup._id,
    customerId,
    amountMinor,
    currency: "usd",
    status: "PENDING",
  });

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      
      customer_email: email,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `WasteWise Pickup - ${pickup.requestNumber}`,
            },
            unit_amount: amountMinor,
          },
          quantity: 1,
        },
      ],
      metadata: {
        transactionId: String(transaction._id),
        pickupRequestId: String(pickup._id),
        requestNumber: pickup.requestNumber,
      },
      success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL}/payment/cancel?request_id=${pickup._id}`,
    });

    transaction.stripeCheckoutSessionId = session.id;
    await transaction.save();

    await PickupRequest.findByIdAndUpdate(pickup._id, {
      paymentStatus: "PENDING",
    });

    return {
      checkoutUrl: session.url,
      sessionId: session.id,
      transactionId: transaction._id,
    };
  } catch (error) {
    transaction.status = "FAILED";
    await transaction.save();
    throw error;
  }
}

// Get payment information for a customer's own request
export async function getCustomerPayment(pickupRequestId, customerId) {
  if (!mongoose.isObjectIdOrHexString(pickupRequestId)) {
    throw new PaymentError(400, "Invalid pickup request ID.");
  }

  const pickup = await PickupRequest.findOne({
    _id: pickupRequestId,
    customerId,
  });

  if (!pickup) {
    throw new PaymentError(404, "Pickup request not found.");
  }

  const transactions = await PaymentTransaction.find({
    pickupRequest: pickup._id,
    customerId,
  }).sort({ createdAt: -1 });

  return {
    paymentStatus: pickup.paymentStatus,
    requestStatus: pickup.status,
    finalFee: pickup.finalFee,
    transactions,
  };
}

// Process verified Stripe webhook events
export async function processStripeEvent(event) {
  const session = event.data.object;

  if (event.type === "checkout.session.completed") {
    if (session.payment_status !== "paid") {
      return { received: true, message: "Payment is not yet paid." };
    }

    const transaction = await PaymentTransaction.findOne({
      stripeCheckoutSessionId: session.id,
    });

    if (!transaction) {
      throw new PaymentError(404, "Payment transaction not found.");
    }

    if (transaction.status === "PAID") {
      return { received: true, message: "Payment already processed." };
    }

    const pickup = await PickupRequest.findOne({
      _id: transaction.pickupRequest,
      customerId: transaction.customerId,
    });

    if (!pickup) {
      throw new PaymentError(404, "Pickup request not found.");
    }

    transaction.status = "PAID";
    transaction.stripePaymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;

    await transaction.save();

    if (pickup.paymentStatus !== "PAID") {
      pickup.paymentStatus = "PAID";
      pickup.status = "PAID";
      await pickup.save();
    }

    return { received: true, message: "Payment processed successfully." };
  }

  if (event.type === "checkout.session.expired") {
    const transaction = await PaymentTransaction.findOne({
      stripeCheckoutSessionId: session.id,
    });

    if (!transaction || transaction.status === "PAID") {
      return { received: true };
    }

    transaction.status = "EXPIRED";
    await transaction.save();

    await PickupRequest.findOneAndUpdate(
      {
        _id: transaction.pickupRequest,
        customerId: transaction.customerId,
        paymentStatus: "PENDING",
      },
      { paymentStatus: "UNPAID" },
    );

    return { received: true, message: "Checkout session expired." };
  }

  return { received: true, message: "Event ignored." };
}


