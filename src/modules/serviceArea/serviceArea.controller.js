import * as serviceAreaService from "./serviceArea.service.js";

function respondWithError(res, error) {
  if (error instanceof serviceAreaService.ServiceAreaError) {
    return res.status(error.status).json({ message: error.message });
  }
  return res.status(500).json({ message: "An unexpected error occurred." });
}

export async function createServiceArea(req, res) {
  try {
    return res.status(201).json(await serviceAreaService.createServiceArea(req.body));
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getServiceAreas(req, res) {
  try {
    return res.json(await serviceAreaService.getActiveServiceAreas());
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getAllServiceAreas(req, res) {
  try {
    return res.json(await serviceAreaService.getAllServiceAreas());
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getServiceArea(req, res) {
  try {
    return res.json(await serviceAreaService.getServiceAreaById(req.params.id));
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function updateServiceArea(req, res) {
  try {
    return res.json(await serviceAreaService.updateServiceArea(req.params.id, req.body));
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function deactivateServiceArea(req, res) {
  try {
    return res.json(await serviceAreaService.deactivateServiceArea(req.params.id));
  } catch (error) {
    return respondWithError(res, error);
  }
}
