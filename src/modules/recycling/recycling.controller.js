import {
  createRecyclingRecord,
  processRecyclingRecord,
  getAllRecyclingRecords,
  RecyclingError,
} from "./recycling.service.js";

function respondWithError(res, error) {
  if (error instanceof RecyclingError) {
    return res.status(error.status).json({ message: error.message });
  }

  console.error(error);
  return res.status(500).json({
    message: "Internal server error.",
  });
}

export async function createRecord(req, res) {
  try {
    const record = await createRecyclingRecord(
      req.params.pickupRequestId,
      req.user.id,
      req.body,
    );

    return res.status(201).json({
      message: "Recycling record created successfully.",
      data: record,
    });
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function processRecord(req, res) {
  try {
    const result = await processRecyclingRecord(
      req.params.id,
      req.user.id,
      req.body,
    );

    return res.status(200).json({
      message: "Recycling record processed successfully.",
      data: result,
    });
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getAllRecords(req, res) {
  try {
    const records = await getAllRecyclingRecords();

    return res.status(200).json({
      message: "Recycling records retrieved successfully.",
      data: records,
    });
  } catch (error) {
    return respondWithError(res, error);
  }
}
