import mongoose from "mongoose";
import Category from "./category.model.js";

class CategoryError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new CategoryError(400, "Invalid category ID.");
  }
}

function validateInput(input, partial = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new CategoryError(400, "A category object is required.");
  }

  const allowed = ["name", "description", "image", "pricePerKg"];

  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new CategoryError(
      400,
      "Only name, description, image and pricePerKg are accepted.",
    );
  }

  if (
    (!partial || "name" in input) &&
    (typeof input.name !== "string" || !input.name.trim())
  ) {
    throw new CategoryError(400, "Category name is required.");
  }

  for (const field of ["description", "image"]) {
    if (field in input && typeof input[field] !== "string") {
      throw new CategoryError(400, `${field} must be a string.`);
    }
  }

  if (
    "pricePerKg" in input &&
    (typeof input.pricePerKg !== "number" ||
      !Number.isFinite(input.pricePerKg) ||
      input.pricePerKg < 0)
  ) {
    throw new CategoryError(
      400,
      "Price per kg must be a valid non-negative number.",
    );
  }

  if (partial && Object.keys(input).length === 0) {
    throw new CategoryError(400, "Provide at least one field to update.");
  }
}

async function handleWrite(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 11000) {
      throw new CategoryError(409, "A category with this name already exists.");
    }
    throw error;
  }
}

export async function createCategory(input) {
  validateInput(input);
  return handleWrite(() => Category.create(input));
}

export async function getActiveCategories() {
  return Category.find({ isActive: true }).sort({ name: 1 });
}

export async function getCategoryById(id) {
  validateId(id);
  const category = await Category.findOne({ _id: id, isActive: true });

  if (!category) {
    throw new CategoryError(404, "Category not found.");
  }

  return category;
}

export async function updateCategory(id, input) {
  validateId(id);
  validateInput(input, true);

  const category = await handleWrite(() =>
    Category.findOneAndUpdate(
      { _id: id, isActive: true },
      { $set: input },
      { new: true, runValidators: true },
    ),
  );

  if (!category) {
    throw new CategoryError(404, "Category not found.");
  }

  return category;
}

export async function deactivateCategory(id) {
  validateId(id);

  const category = await Category.findOneAndUpdate(
    { _id: id, isActive: true },
    { $set: { isActive: false } },
    { new: true },
  );

  if (!category) {
    throw new CategoryError(404, "Category not found.");
  }

  return category;
}

export { CategoryError };
