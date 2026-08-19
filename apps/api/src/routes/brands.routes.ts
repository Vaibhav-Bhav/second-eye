import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { listBrands, createBrand } from '../controllers/brands.controller';

const router = Router();

router.get('/', listBrands); // public

router.post('/', requireAuth, requireRole('Owner'), createBrand);

export default router;
