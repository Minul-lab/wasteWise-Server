import mongoose from "mongoose";
import ServiceArea from "./serviceArea.model.js";

class ServiceAreaError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new ServiceAreaError(400, "Invalid service area ID.");
  }
}

function validateInput(input, partial = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ServiceAreaError(400, "A service area object is required.");
  }

  const allowed = ["name", "city", "district", "description", "isActive"];
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new ServiceAreaError(400, "Unsupported service area fields.");
  }

  for (const field of ["name", "city", "district"]) {
    if ((!partial || field in input) &&
        (typeof input[field] !== "string" || !input[field].trim())) {
      throw new ServiceAreaError(400, `${field} is required.`);
    }
  }

  if ("description" in input && typeof input.description !== "string") {
    throw new ServiceAreaError(400, "description must be a string.");
  }

  if ("isActive" in input && typeof input.isActive !== "boolean") {
    throw new ServiceAreaError(400, "isActive must be a boolean.");
  }

  if (partial && Object.keys(input).length === 0) {
    throw new ServiceAreaError(400, "Provide at least one field to update.");
  }
}

async function handleWrite(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 11000) {
      throw new ServiceAreaError(409, "A service area with this name, city and district already exists.");
    }
    throw error;
  }
}

export async function createServiceArea(input) {
  validateInput(input);
  return handleWrite(() => ServiceArea.create(input));
}

export async function getActiveServiceAreas() {
  return ServiceArea.find({ isActive: true }).sort({ name: 1, city: 1, district: 1 });
}

export async function getAllServiceAreas() {
  return ServiceArea.find().sort({ name: 1, city: 1, district: 1 });
}

export async function getServiceAreaById(id) {
  validateId(id);
  const area = await ServiceArea.findOne({ _id: id, isActive: true });
  if (!area) {
    throw new ServiceAreaError(404, "Service area not found.");
  }
  return area;
}

export async function updateServiceArea(id, input) {
  validateId(id);
  validateInput(input, true);

  const area = await handleWrite(() => ServiceArea.findByIdAndUpdate(
    id, { $set: input }, { new: true, runValidators: true },
  ));
  if (!area) {
    throw new ServiceAreaError(404, "Service area not found.");
  }
  return area;
}

export async function deactivateServiceArea(id) {
  validateId(id);
  const area = await ServiceArea.findOneAndUpdate(
    { _id: id, isActive: true }, { $set: { isActive: false } }, { new: true },
  );
  if (!area) {
    throw new ServiceAreaError(404, "Service area not found.");
  }
  return area;
}

export { ServiceAreaError };
