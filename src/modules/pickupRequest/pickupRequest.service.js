import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Category from "../category/category.model.js";
import ServiceArea from "../serviceArea/serviceArea.model.js";
import PickupRequest, { pickupRequestStatuses } from "./pickupRequest.model.js";

export class PickupEstimateError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const User = mongoose.connection.collection("user");

// -------------------- Validation Helpers --------------------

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

// -------------------- Pickup Estimate --------------------

export async function calculatePickupEstimate(serviceArea, items) {
  if (!mongoose.isObjectIdOrHexString(serviceArea)) {
    throw new PickupEstimateError(400, "Invalid service area ID.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new PickupEstimateError(
      400,
      "At least one waste category is required.",
    );
  }

  for (const item of items) {
    if (
      !item ||
      !mongoose.isObjectIdOrHexString(item.category) ||
      typeof item.estimatedWeightKg !== "number" ||
      !Number.isFinite(item.estimatedWeightKg) ||
      item.estimatedWeightKg <= 0
    ) {
      throw new PickupEstimateError(
        400,
        "Each item needs a valid category and positive weight.",
      );
    }
  }

  const categoryIds = items.map((item) => String(item.category).toLowerCase());

  if (new Set(categoryIds).size !== categoryIds.length) {
    throw new PickupEstimateError(
      400,
      "Duplicate waste categories are not supported.",
    );
  }

  const [area, categories] = await Promise.all([
    ServiceArea.findOne({ _id: serviceArea, isActive: true }),
    Category.find({
      _id: { $in: categoryIds },
      isActive: true,
    }),
  ]);

  if (!area || categories.length !== categoryIds.length) {
    throw new PickupEstimateError(
      404,
      "An active service area or category was not found.",
    );
  }

  const categoriesById = new Map(
    categories.map((category) => [
      String(category._id).toLowerCase(),
      category,
    ]),
  );

  const snapshots = items.map((item) => {
    const category = categoriesById.get(String(item.category).toLowerCase());

    return {
      category: category._id,
      categoryName: category.name,
      estimatedWeightKg: item.estimatedWeightKg,
      unitPrice: category.pricePerKg,
    };
  });

  const estimatedFee = snapshots.reduce(
    (total, item) => total + item.estimatedWeightKg * item.unitPrice,
    0,
  );

  if (
    !Number.isFinite(estimatedFee) ||
    snapshots.some(
      (item) => !Number.isFinite(item.unitPrice) || item.unitPrice < 0,
    )
  ) {
    throw new PickupEstimateError(
      400,
      "The estimated fee could not be calculated.",
    );
  }

  return {
    serviceArea: area._id,
    serviceAreaSnapshot: {
      name: area.name,
      city: area.city,
      district: area.district,
    },
    items: snapshots,
    estimatedFee,
  };
}

// -------------------- Create Pickup Request --------------------

export async function createPickupRequest(customerId, details) {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    throw new PickupEstimateError(400, "Pickup request details are required.");
  }

  const {
    serviceArea,
    items,
    pickupAddress,
    preferredPickupDate,
    preferredTimeSlot,
    additionalInstructions = "",
  } = details;

  validateRequiredString(customerId, "Customer ID");
  validateRequiredString(pickupAddress, "Pickup address");
  validateRequiredString(preferredTimeSlot, "Preferred time slot");

  if (typeof additionalInstructions !== "string") {
    throw new PickupEstimateError(
      400,
      "Additional instructions must be a string.",
    );
  }

  if (
    !(preferredPickupDate instanceof Date) &&
    (typeof preferredPickupDate !== "string" || !preferredPickupDate.trim())
  ) {
    throw new PickupEstimateError(
      400,
      "A valid preferred pickup date is required.",
    );
  }

  const date = new Date(preferredPickupDate);

  if (!Number.isFinite(date.getTime())) {
    throw new PickupEstimateError(
      400,
      "A valid preferred pickup date is required.",
    );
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
      if (error.code !== 11000 || !error.keyPattern?.requestNumber) {
        throw error;
      }
    }
  }

  throw new PickupEstimateError(
    409,
    "Could not generate a unique request number.",
  );
}

// -------------------- Get Requests --------------------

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

// -------------------- Customer Cancellation --------------------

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

  const existing = await PickupRequest.findOne({ _id: id, customerId });

  if (!existing) {
    throw new PickupEstimateError(404, "Pickup request not found.");
  }

  throw new PickupEstimateError(
    409,
    "Only REQUESTED, APPROVED, or SCHEDULED requests can be cancelled.",
  );
}

// -------------------- Admin Request Management --------------------

export async function rejectPickupRequest(id, reason) {
  validateRequestId(id);
  validateRequiredString(reason, "Rejection reason");

  const request = await PickupRequest.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ["REQUESTED", "APPROVED", "SCHEDULED"] },
    },
    {
      $set: {
        status: "REJECTED",
        rejectionReason: reason.trim(),
      },
      $unset: { assignedOperatorId: "" },
    },
    { new: true, runValidators: true },
  );

  if (request) return request;

  const existing = await PickupRequest.findById(id);

  if (!existing) {
    throw new PickupEstimateError(404, "Pickup request not found.");
  }

  throw new PickupEstimateError(
    409,
    "Only requests before collection can be rejected.",
  );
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

  if (!existing) {
    throw new PickupEstimateError(404, "Pickup request not found.");
  }

  throw new PickupEstimateError(409, message);
}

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

// -------------------- Operator: Assigned Requests --------------------

export async function getAssignedPickupRequests(operatorId, status) {
  validateRequiredString(operatorId, "Operator ID");

  if (status !== undefined && !pickupRequestStatuses.includes(status)) {
    throw new PickupEstimateError(400, "Invalid pickup request status.");
  }

  const filter = { assignedOperatorId: operatorId };

  if (status !== undefined) {
    filter.status = status;
  }

  return PickupRequest.find(filter).sort({ createdAt: -1 });
}

// -------------------- Operator: Schedule Pickup --------------------

export async function schedulePickup(id, operatorId, schedule) {
  validateRequestId(id);
  validateRequiredString(operatorId, "Operator ID");

  if (!schedule || typeof schedule !== "object") {
    throw new PickupEstimateError(400, "Schedule details are required.");
  }

  const { confirmedPickupDate, confirmedTimeSlot } = schedule;
  const date = new Date(confirmedPickupDate);

  if (!confirmedPickupDate || !Number.isFinite(date.getTime())) {
    throw new PickupEstimateError(
      400,
      "A valid confirmed pickup date is required.",
    );
  }

  validateRequiredString(confirmedTimeSlot, "Confirmed time slot");

  const request = await PickupRequest.findOneAndUpdate(
    {
      _id: id,
      assignedOperatorId: operatorId,
      status: "APPROVED",
    },
    {
      $set: {
        confirmedPickupDate: date,
        confirmedTimeSlot: confirmedTimeSlot.trim(),
        status: "SCHEDULED",
      },
    },
    { new: true, runValidators: true },
  );

  if (request) return request;

  const existing = await PickupRequest.findOne({
    _id: id,
    assignedOperatorId: operatorId,
  });

  if (!existing) {
    throw new PickupEstimateError(404, "Assigned pickup request not found.");
  }

  throw new PickupEstimateError(
    409,
    "Only APPROVED requests can be scheduled.",
  );
}

// -------------------- Calculate Actual Collection Fee --------------------

export function calculateCollectionResult(items, collectedItems) {
  if (
    !Array.isArray(items) ||
    !items.length ||
    !Array.isArray(collectedItems) ||
    collectedItems.length !== items.length
  ) {
    throw new PickupEstimateError(
      400,
      "Provide actual weights for every selected category.",
    );
  }

  const weights = new Map();

  for (const entry of collectedItems) {
    if (
      !entry ||
      !mongoose.isObjectIdOrHexString(entry.category) ||
      typeof entry.actualWeightKg !== "number" ||
      !Number.isFinite(entry.actualWeightKg) ||
      entry.actualWeightKg < 0
    ) {
      throw new PickupEstimateError(
        400,
        "Each collected item needs a valid category and non-negative weight.",
      );
    }

    const categoryId = String(entry.category).toLowerCase();

    if (weights.has(categoryId)) {
      throw new PickupEstimateError(
        400,
        "Duplicate collected categories are not supported.",
      );
    }

    weights.set(categoryId, entry.actualWeightKg);
  }

  const seen = new Set();
  let finalFee = 0;

  const updatedItems = items.map((item) => {
    const categoryId = String(item.category).toLowerCase();

    if (seen.has(categoryId) || !weights.has(categoryId)) {
      throw new PickupEstimateError(
        400,
        "Provide exactly one weight for each selected category.",
      );
    }

    seen.add(categoryId);

    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new PickupEstimateError(400, "A saved unit price is invalid.");
    }

    const actualWeightKg = weights.get(categoryId);
    finalFee += actualWeightKg * item.unitPrice;

    return {
      category: item.category,
      categoryName: item.categoryName,
      estimatedWeightKg: item.estimatedWeightKg,
      unitPrice: item.unitPrice,
      actualWeightKg,
    };
  });

  if (!Number.isFinite(finalFee)) {
    throw new PickupEstimateError(
      400,
      "The final fee could not be calculated.",
    );
  }

  return { items: updatedItems, finalFee };
}

// -------------------- Operator: Record Collection --------------------

export async function recordCollection(
  id,
  operatorId,
  collectedItems,
  collectionProofImageUrl = "",
  collectionNotes = "",
) {
  validateRequestId(id);
  validateRequiredString(operatorId, "Operator ID");

  if (typeof collectionProofImageUrl !== "string") {
    throw new PickupEstimateError(400, "Collection proof must be a string.");
  }

  if (typeof collectionNotes !== "string") {
    throw new PickupEstimateError(400, "Collection notes must be a string.");
  }

  const existing = await PickupRequest.findOne({
    _id: id,
    assignedOperatorId: operatorId,
  });

  if (!existing) {
    throw new PickupEstimateError(404, "Assigned pickup request not found.");
  }

  if (existing.status !== "SCHEDULED") {
    throw new PickupEstimateError(
      409,
      "Only SCHEDULED requests can have collection recorded.",
    );
  }

  const result = calculateCollectionResult(existing.items, collectedItems);

  const request = await PickupRequest.findOneAndUpdate(
    {
      _id: id,
      assignedOperatorId: operatorId,
      status: "SCHEDULED",
    },
    {
      $set: {
        items: result.items,
        finalFee: result.finalFee,
        collectedAt: new Date(),
        collectionProofImageUrl: collectionProofImageUrl.trim(),
        collectionNotes: collectionNotes.trim(),
        status: "AWAITING_PAYMENT",
        paymentStatus: "UNPAID",
      },
    },
    { new: true, runValidators: true },
  );

  if (!request) {
    throw new PickupEstimateError(
      409,
      "The request changed before collection could be recorded. Refresh and try again.",
    );
  }

  return request;
}
