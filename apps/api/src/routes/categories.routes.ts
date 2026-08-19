import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { listCategories, createCategory, updateCategory, archiveCategory } from '../controllers/categories.controller';

const router = Router();

router.get('/', listCategories); // public

router.post('/', requireAuth, requireRole('Owner'), createCategory);
router.put('/:id', requireAuth, requireRole('Owner'), updateCategory);
router.delete('/:id', requireAuth, requireRole('Owner'), archiveCategory);

export default router;
