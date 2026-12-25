import mongoose from 'mongoose';

export const pickupRequestStatuses = [
  'REQUESTED', 'APPROVED', 'REJECTED', 'SCHEDULED', 'COLLECTED',
  'AWAITING_PAYMENT', 'PAID', 'COMPLETED', 'CANCELLED',
];

const wasteItemSchema = new mongoose.Schema({
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  categoryName: { type: String, required: true, trim: true },
  estimatedWeightKg: { type: Number, required: true, min: 0.001 },
  unitPrice: { type: Number, required: true, min: 0 },
  description: { type: String, trim: true },
  image: { type: String, trim: true },
}, { _id: false });

const pickupRequestSchema = new mongoose.Schema({
  requestNumber: { type: String, required: true, unique: true, trim: true },
  customerId: { type: String, required: true, index: true },
  items: {
    type: [wasteItemSchema],
    required: true,
    validate: {
      validator: (items) => items.length > 0,
      message: 'At least one waste category is required.',
    },
  },
  pickupAddress: { type: String, required: true, trim: true },
  cityOrArea: { type: String, required: true, trim: true },
  preferredPickupDate: { type: Date, required: true },
  preferredTimeSlot: { type: String, required: true, trim: true },
  additionalInstructions: { type: String, trim: true, default: '' },
  status: { type: String, enum: pickupRequestStatuses, default: 'REQUESTED', index: true },
  assignedOperatorId: { type: String, index: true },
  paymentStatus: {
    type: String,
    enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED'],
    default: 'UNPAID',
  },
  estimatedFee: { type: Number, required: true, min: 0 },
}, { timestamps: true });

export default mongoose.model('PickupRequest', pickupRequestSchema);
