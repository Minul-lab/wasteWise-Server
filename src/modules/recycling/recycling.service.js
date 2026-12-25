import mongoose from "mongoose";
import PickupRequest from "../pickupRequest/pickupRequest.model.js";
import RecyclingRecord from "./recycling.model.js";

export class RecyclingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validWeight(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function sameWeight(a, b) {
  return Number.isFinite(a) && Number.isFinite(b) &&
    Math.abs(a - b) <= Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b)) * 8;
}

export function validateRecyclingWeights(pickup, input) {
  if (!pickup || pickup.status !== "PAID") {
    throw new RecyclingError(409, "The pickup must be paid before recycling.");
  }
  if (!input || !mongoose.isObjectIdOrHexString(input.category)) {
    throw new RecyclingError(400, "Invalid category ID.");
  }
  const item = pickup.items.find((entry) => String(entry.category).toLowerCase() === String(input.category).toLowerCase());
  if (!item) throw new RecyclingError(400, "Category does not belong to this pickup.");
  const { actualWeightKg, recyclableWeightKg, nonRecyclableWeightKg } = input;
  if (![actualWeightKg, recyclableWeightKg, nonRecyclableWeightKg].every(validWeight) ||
      !validWeight(item.actualWeightKg)) {
    throw new RecyclingError(400, "Weights must be finite and non-negative.");
  }
  if (!sameWeight(actualWeightKg, item.actualWeightKg)) {
    throw new RecyclingError(400, "Actual weight must match the collected weight.");
  }
  if (!sameWeight(recyclableWeightKg + nonRecyclableWeightKg, actualWeightKg)) {
    throw new RecyclingError(400, "Recyclable and non-recyclable weights must equal actual weight.");
  }
  return {
    category: item.category,
    actualWeightKg: item.actualWeightKg,
    recyclableWeightKg,
    nonRecyclableWeightKg,
  };
}

export function canCompletePickup(pickup, records) {
  if (!pickup || pickup.status !== "PAID" || !Array.isArray(pickup.items) ||
      !pickup.items.length || !Array.isArray(records)) return false;
  const categories = new Set(pickup.items.map((item) => String(item.category).toLowerCase()));
  if (categories.size !== pickup.items.length) return false;
  const processed = new Set(records
    .filter((record) => record.status === "PROCESSED" &&
      String(record.pickupRequest) === String(pickup._id))
    .map((record) => String(record.category).toLowerCase()));
  return [...categories].every((category) => processed.has(category));
}

export async function completePickupIfRecycled(pickupRequestId) {
  if (!mongoose.isObjectIdOrHexString(pickupRequestId)) {
    throw new RecyclingError(400, "Invalid pickup request ID.");
  }
  const pickup = await PickupRequest.findById(pickupRequestId);
  if (!pickup) throw new RecyclingError(404, "Pickup request not found.");
  const records = await RecyclingRecord.find({ pickupRequest: pickupRequestId, status: "PROCESSED" });
  if (!canCompletePickup(pickup, records)) return null;
  return PickupRequest.findOneAndUpdate(
    { _id: pickupRequestId, status: "PAID" },
    { $set: { status: "COMPLETED" } },
    { new: true, runValidators: true },
  );
}


export function prepareRecyclingRecord(pickup, input, status = "PENDING") {
  if (!pickup?._id) throw new RecyclingError(404, "Pickup request not found.");
  if (!["PENDING", "PROCESSED"].includes(status)) {
    throw new RecyclingError(400, "Invalid recycling status.");
  }
  const weights = validateRecyclingWeights(pickup, input);
  for (const field of ["recyclingCenter", "notes"]) {
    if (input[field] !== undefined && typeof input[field] !== "string") {
      throw new RecyclingError(400, `${field} must be a string.`);
    }
  }
  return {
    pickupRequest: pickup._id,
    ...weights,
    recyclingCenter: input.recyclingCenter?.trim(),
    notes: input.notes?.trim() ?? "",
    status,
  };
}

export async function getAllRecyclingRecords() {
  return RecyclingRecord.find().sort({ createdAt: -1 });
}

export async function createRecyclingRecord(
  pickupRequestId,
  operatorId,
  input,
) {
  if (!mongoose.isObjectIdOrHexString(pickupRequestId)) {
    throw new RecyclingError(400, "Invalid pickup request ID.");
  }

  const pickup = await PickupRequest.findById(pickupRequestId);

  if (!pickup) {
    throw new RecyclingError(404, "Pickup request not found.");
  }

  if (String(pickup.assignedOperatorId) !== String(operatorId)) {
    throw new RecyclingError(403, "This pickup is not assigned to you.");
  }

  const recordData = prepareRecyclingRecord(pickup, input, "PENDING");

  try {
    return await RecyclingRecord.create(recordData);
  } catch (error) {
    if (error.code === 11000) {
      throw new RecyclingError(
        409,
        "A recycling record already exists for this category.",
      );
    }
    throw error;
  }
}

export async function processRecyclingRecord(recordId, operatorId, input) {
  if (!mongoose.isObjectIdOrHexString(recordId)) {
    throw new RecyclingError(400, "Invalid recycling record ID.");
  }

  const record = await RecyclingRecord.findById(recordId);

  if (!record) {
    throw new RecyclingError(404, "Recycling record not found.");
  }

  const pickup = await PickupRequest.findById(record.pickupRequest);

  if (!pickup) {
    throw new RecyclingError(404, "Pickup request not found.");
  }

  if (String(pickup.assignedOperatorId) !== String(operatorId)) {
    throw new RecyclingError(403, "This pickup is not assigned to you.");
  }

  if (record.status !== "PENDING") {
    throw new RecyclingError(
      409,
      "This recycling record has already been processed.",
    );
  }

  if (
    input.recyclingCenter !== undefined &&
    typeof input.recyclingCenter !== "string"
  ) {
    throw new RecyclingError(400, "Recycling center must be a string.");
  }

  if (input.notes !== undefined && typeof input.notes !== "string") {
    throw new RecyclingError(400, "Notes must be a string.");
  }

  record.recyclingCenter =
    input.recyclingCenter?.trim() ?? record.recyclingCenter;
  record.notes = input.notes?.trim() ?? record.notes;
  record.status = "PROCESSED";

  await record.save();

  const completedPickup = await completePickupIfRecycled(pickup._id);

  return {
    record,
    pickup: completedPickup,
  };
}
