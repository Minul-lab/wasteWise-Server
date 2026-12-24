import * as categoryService from './category.service.js';

function respondWithError(res, error) {
  if (error instanceof categoryService.CategoryError) {
    return res.status(error.status).json({ message: error.message });
  }
  return res.status(500).json({ message: 'An unexpected error occurred.' });
}

export async function createCategory(req, res) {
  try {
    const category = await categoryService.createCategory(req.body);
    return res.status(201).json(category);
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getCategories(req, res) {
  try {
    return res.json(await categoryService.getActiveCategories());
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function getCategory(req, res) {
  try {
    return res.json(await categoryService.getCategoryById(req.params.id));
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function updateCategory(req, res) {
  try {
    return res.json(await categoryService.updateCategory(req.params.id, req.body));
  } catch (error) {
    return respondWithError(res, error);
  }
}

export async function deactivateCategory(req, res) {
  try {
    return res.json(await categoryService.deactivateCategory(req.params.id));
  } catch (error) {
    return respondWithError(res, error);
  }
}
