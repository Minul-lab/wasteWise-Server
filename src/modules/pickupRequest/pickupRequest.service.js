import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Category from "../category/category.model.js";
import ServiceArea from "../serviceArea/serviceArea.model.js";
import PickupRequest, { pickupRequestStatuses } from "./pickupRequest.model.js";


class PickupEstimateError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const User = mongoose.connection.collection("user");

export async function calculatePickupEstimate(serviceArea, items) {
  if (!mongoose.isObjectIdOrHexString(serviceArea)) {
    throw new PickupEstimateError(400, "Invalid service area ID.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new PickupEstimateError(400, "At least one waste category is required.");
  }

  for (const item of items) {
    if (!item || !mongoose.isObjectIdOrHexString(item.category) ||
        typeof item.estimatedWeightKg !== "number" ||
        !Number.isFinite(item.estimatedWeightKg) || item.estimatedWeightKg <= 0) {
      throw new PickupEstimateError(400, "Each item needs a valid category and positive weight.");
    }
  }

  const categoryIds = [...new Set(items.map((item) => String(item.category).toLowerCase()))];
  const [area, categories] = await Promise.all([
    ServiceArea.findOne({ _id: serviceArea, isActive: true }),
    Category.find({ _id: { $in: categoryIds }, isActive: true }),
  ]);

  if (!area || categories.length !== categoryIds.length) {
    throw new PickupEstimateError(404, "An active service area or category was not found.");
  }

  const categoriesById = new Map(categories.map((category) => [String(category._id).toLowerCase(), category]));
  const snapshots = items.map((item) => {
    const category = categoriesById.get(String(item.category).toLowerCase());
    return {
      category: category._id,
      categoryName: category.name,
      estimatedWeightKg: item.estimatedWeightKg,
      unitPrice: category.pricePerKg,
    };
  });
  const estimatedFee = snapshots.reduce((total, item) => total + item.estimatedWeightKg * item.unitPrice, 0);

  if (!Number.isFinite(estimatedFee) || snapshots.some((item) => !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
    throw new PickupEstimateError(400, "The estimated fee could not be calculated.");
  }

  return {
    serviceArea: area._id,
    serviceAreaSnapshot: { name: area.name, city: area.city, district: area.district },
    items: snapshots,
    estimatedFee,
  };
}

export { PickupEstimateError };




function validateRequestId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new PickupEstimateError(400, "Invalid pickup request ID.");
  }
}

function validateRequiredString(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new PickupEstimateError(400, `${field} is required.`);
  }
}
async function validateOperator(operatorId) {
  validateRequiredString(operatorId, "Operator ID");

  if (!mongoose.isObjectIdOrHexString(operatorId)) {
    throw new PickupEstimateError(400, "Invalid operator ID.");
  }

  const operator = await User.findOne({
    _id: new mongoose.Types.ObjectId(operatorId),
    role: "operator",
  });

  if (!operator) {
    throw new PickupEstimateError(404, "Operator not found.");
  }

  return String(operator._id);
}

export async function createPickupRequest(customerId, details) {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    throw new PickupEstimateError(400, "Pickup request details are required.");
  }

  const {
    serviceArea, items, pickupAddress, preferredPickupDate,
    preferredTimeSlot, additionalInstructions = "",
  } = details;

  validateRequiredString(customerId, "Customer ID");
  validateRequiredString(pickupAddress, "Pickup address");
  validateRequiredString(preferredTimeSlot, "Preferred time slot");
  if (typeof additionalInstructions !== "string") {
    throw new PickupEstimateError(400, "Additional instructions must be a string.");
  }

  if (!(preferredPickupDate instanceof Date) &&
      (typeof preferredPickupDate !== "string" || !preferredPickupDate.trim())) {
    throw new PickupEstimateError(400, "A valid preferred pickup date is required.");
  }
  const date = new Date(preferredPickupDate);
  if (!Number.isFinite(date.getTime())) {
    throw new PickupEstimateError(400, "A valid preferred pickup date is required.");
  }

  const estimate = await calculatePickupEstimate(serviceArea, items);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await PickupRequest.create({
        requestNumber: `WR-${randomUUID()}`,
        customerId,
        ...estimate,
        pickupAddress,
        preferredPickupDate: date,
        preferredTimeSlot,
        additionalInstructions,
      });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.requestNumber) throw error;
    }
  }

  throw new PickupEstimateError(409, "Could not generate a unique request number.");
}

export async function getPickupRequests(status) {
  if (status !== undefined && !pickupRequestStatuses.includes(status)) {
    throw new PickupEstimateError(400, "Invalid pickup request status.");
  }
  const filter = status === undefined ? {} : { status };
  return PickupRequest.find(filter).sort({ createdAt: -1 });
}

export async function getPickupRequestById(id, customerId = null) {
  validateRequestId(id);

  const filter = { _id: id };

  // If customerId is provided, restrict lookup to that customer.
  if (customerId) {
    validateRequiredString(customerId, "Customer ID");
    filter.customerId = customerId;
  }

  const request = await PickupRequest.findOne(filter);

  if (!request) {
    throw new PickupEstimateError(404, "Pickup request not found.");
  }

  return request;
}

export async function getCustomerPickupRequests(customerId) {
  validateRequiredString(customerId, "Customer ID");
  return PickupRequest.find({ customerId }).sort({ createdAt: -1 });
}

export async function cancelPickupRequest(id, customerId) {
  validateRequestId(id);
  validateRequiredString(customerId, "Customer ID");

  const request = await PickupRequest.findOneAndUpdate(
    {
      _id: id,
      customerId,
      status: { $in: ["REQUESTED", "APPROVED", "SCHEDULED"] },
    },
    { $set: { status: "CANCELLED" } },
    { new: true, runValidators: true },
  );

  if (request) return request;

  // Only check within this customer's records.
  const existing = await PickupRequest.findOne({ _id: id, customerId });

  if (!existing) {
    throw new PickupEstimateError(404, "Pickup request not found.");
  }

  throw new PickupEstimateError(
    409,
    "Only REQUESTED, APPROVED, or SCHEDULED requests can be cancelled.",
  );
}

export async function rejectPickupRequest(id, reason) {
  validateRequestId(id);
  validateRequiredString(reason, "Rejection reason");

  const request = await PickupRequest.findOneAndUpdate(
    { _id: id, status: { $in: ["REQUESTED", "APPROVED", "SCHEDULED"] } },
    { $set: { status: "REJECTED", rejectionReason: reason.trim() }, $unset: { assignedOperatorId: "" } },
    { new: true, runValidators: true },
  );

  if (request) return request;

  const existing = await PickupRequest.findById(id);
  if (!existing) throw new PickupEstimateError(404, "Pickup request not found.");
  throw new PickupEstimateError(409, "Only requests before collection can be rejected.");
}


async function updateRequestInStatuses(id, statuses, update, message) {
  validateRequestId(id);

  const request = await PickupRequest.findOneAndUpdate(
    { _id: id, status: { $in: statuses } },
    update,
    { new: true, runValidators: true },
  );
  if (request) return request;

  const existing = await PickupRequest.findById(id);
  if (!existing) throw new PickupEstimateError(404, "Pickup request not found.");
  throw new PickupEstimateError(409, message);
}

// These state transitions do not verify the supplied operator ID.
export async function approvePickupRequest(id, operatorId) {
  const validOperatorId = await validateOperator(operatorId);

  return updateRequestInStatuses(
    id,
    ["REQUESTED"],
    {
      $set: {
        status: "APPROVED",
        assignedOperatorId: validOperatorId,
      },
    },
    "Only REQUESTED requests can be approved.",
  );
}

export async function assignPickupOperator(id, operatorId) {
  const validOperatorId = await validateOperator(operatorId);

  return updateRequestInStatuses(
    id,
    ["APPROVED", "SCHEDULED"],
    { $set: { assignedOperatorId: validOperatorId } },
    "Only APPROVED or SCHEDULED requests can be reassigned.",
  );
}
