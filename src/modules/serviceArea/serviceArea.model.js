import mongoose from "mongoose";

const serviceAreaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

serviceAreaSchema.index({ name: 1, city: 1, district: 1 }, { unique: true });

export default mongoose.model("ServiceArea", serviceAreaSchema);
