import mongoose from "mongoose";
import Category from "../category/category.model.js";
import ServiceArea from "../serviceArea/serviceArea.model.js";

class PickupEstimateError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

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


