import mongoose from "mongoose";

export const pickupRequestStatuses = [
  "REQUESTED", "APPROVED", "REJECTED", "SCHEDULED", "COLLECTED",
  "AWAITING_PAYMENT", "PAID", "COMPLETED", "CANCELLED",
];

const serviceAreaSnapshotSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  district: { type: String, required: true, trim: true },
}, { _id: false });

const wasteItemSchema = new mongoose.Schema({
  category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
  categoryName: { type: String, required: true, trim: true },
  estimatedWeightKg: { type: Number, required: true, min: Number.MIN_VALUE },
  unitPrice: { type: Number, required: true, min: 0 },
  actualWeightKg: { type: Number, min: 0, validate: Number.isFinite },
}, { _id: false });

const pickupRequestSchema = new mongoose.Schema({
  requestNumber: { type: String, required: true, unique: true, trim: true },
  customerId: { type: String, required: true, index: true },
  serviceArea: { type: mongoose.Schema.Types.ObjectId, ref: "ServiceArea", required: true },
  serviceAreaSnapshot: { type: serviceAreaSnapshotSchema, required: true },
  items: {
    type: [wasteItemSchema],
    required: true,
    validate: {
      validator: (items) => Array.isArray(items) && items.length > 0,
      message: "At least one waste category is required.",
    },
  },
  pickupAddress: { type: String, required: true, trim: true },
  preferredPickupDate: { type: Date, required: true },
  preferredTimeSlot: { type: String, required: true, trim: true },
  additionalInstructions: { type: String, trim: true, default: "" },
  status: { type: String, enum: pickupRequestStatuses, default: "REQUESTED", index: true },
  assignedOperatorId: { type: String, index: true },
  rejectionReason: { type: String, trim: true },
  confirmedPickupDate: { type: Date },
  confirmedTimeSlot: { type: String, trim: true },
  collectedAt: { type: Date },
  collectionProofImageUrl: { type: String, trim: true },
  collectionNotes: { type: String, trim: true },
  finalFee: { type: Number, min: 0, validate: Number.isFinite },
  paymentStatus: {
    type: String,
    enum: ["UNPAID", "PENDING", "PAID", "FAILED"],
    default: "UNPAID",
  },
  estimatedFee: { type: Number, required: true, min: 0 },
}, { timestamps: true });

export default mongoose.model("PickupRequest", pickupRequestSchema);


