import * as pickupRequestService from "./pickupRequest.service.js";

function respondWithError(res, error) {
  if (error instanceof pickupRequestService.PickupEstimateError) {
    return res.status(error.status).json({ message: error.message });
  }
  return res.status(500).json({ message: "An unexpected error occurred." });
}

export async function createPickupRequest(req, res) {
  try {
    const request = await pickupRequestService.createPickupRequest(
      req.user.id,
      req.body,
    );
    return res.status(201).json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getPickupRequests(req, res) {
  try {
    return res.json(
      await pickupRequestService.getPickupRequests(req.query.status),
    );
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getCustomerPickupRequests(req, res) {
  try {
    return res.json(
      await pickupRequestService.getCustomerPickupRequests(req.user.id),
    );
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getPickupRequestById(req, res) {
  try {
    const customerId = req.user.role === "admin" ? null : req.user.id;

    const request = await pickupRequestService.getPickupRequestById(
      req.params.id,
      customerId,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function cancelPickupRequest(req, res) {
  try {
    const request = await pickupRequestService.cancelPickupRequest(
      req.params.id,
      req.user.id,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}
export async function approvePickupRequest(req, res) {
  try {
    const request = await pickupRequestService.approvePickupRequest(
      req.params.id,
      req.body.operatorId,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}
export async function rejectPickupRequest(req, res) {
  try {
    const request = await pickupRequestService.rejectPickupRequest(
      req.params.id,
      req.body.reason,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}
export async function assignPickupOperator(req, res) {
  try {
    const request = await pickupRequestService.assignPickupOperator(
      req.params.id,
      req.body.operatorId,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getAssignedPickupRequests(req, res) {
  try {
    return res.json(
      await pickupRequestService.getAssignedPickupRequests(
        req.user.id,
        req.query.status,
      ),
    );
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function schedulePickup(req, res) {
  try {
    const request = await pickupRequestService.schedulePickup(
      req.params.id,
      req.user.id,
      req.body,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function recordCollection(req, res) {
  try {
    const {
      collectedItems,
      collectionProofImageUrl = "",
      collectionNotes = "",
    } = req.body;

    const request = await pickupRequestService.recordCollection(
      req.params.id,
      req.user.id,
      collectedItems,
      collectionProofImageUrl,
      collectionNotes,
    );

    return res.json(request);
  } catch (error) {
    return respondWithError(res, error);
  }
}
