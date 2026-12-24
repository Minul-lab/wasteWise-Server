import { Router } from 'express';
import * as categoryController from './category.controller.js';

const router = Router();

// Temporary local development mutations. Replace with Admin authorization before frontend integration.
function developmentMutation(req, res, next) {
  if (process.env.NODE_ENV !== 'development' || process.env.ENABLE_CATEGORY_MUTATIONS !== 'true') {
    return res.status(403).json({ message: 'Category mutations are disabled.' });
  }
  return next();
}

router.get('/', categoryController.getCategories);
router.get('/:id', categoryController.getCategory);
router.post('/', developmentMutation, categoryController.createCategory);
router.patch('/:id', developmentMutation, categoryController.updateCategory);
router.delete('/:id', developmentMutation, categoryController.deactivateCategory);

export default router;
