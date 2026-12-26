import mongoose from "mongoose";

const paymentTransactionSchema = new mongoose.Schema({
  pickupRequest: { type: mongoose.Schema.Types.ObjectId, ref: "PickupRequest", required: true, index: true },
  customerId: { type: String, required: true, index: true },
  stripeCheckoutSessionId: { type: String, trim: true, unique: true, sparse: true },
  stripePaymentIntentId: { type: String, trim: true },
  amountMinor: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isSafeInteger,
  },
  currency: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    match: /^[a-z]{3}$/,
    enum: ["usd"],
  },
  status: {
    type: String,
    enum: ["PENDING", "PAID", "FAILED", "EXPIRED", "CANCELLED"],
    default: "PENDING",
  },
}, { timestamps: true });

export default mongoose.model("PaymentTransaction", paymentTransactionSchema);


