import mongoose from "mongoose";

const recyclingRecordSchema = new mongoose.Schema({
  pickupRequest: { type: mongoose.Schema.Types.ObjectId, ref: "PickupRequest", required: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
  actualWeightKg: { type: Number, required: true, min: 0, validate: Number.isFinite },
  recyclableWeightKg: { type: Number, required: true, min: 0, validate: Number.isFinite },
  nonRecyclableWeightKg: { type: Number, required: true, min: 0, validate: Number.isFinite },
  recyclingCenter: { type: String, trim: true },
  notes: { type: String, trim: true, default: "" },
  status: { type: String, enum: ["PENDING", "PROCESSED"], default: "PENDING" },
}, { timestamps: true });

recyclingRecordSchema.index({ pickupRequest: 1, category: 1 }, { unique: true });

export default mongoose.model("RecyclingRecord", recyclingRecordSchema);
