import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { offerSchema } from '@secondeye/validation';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

router.get('/', notImplemented); // public — active offers
router.post('/', requireAuth, requireRole('Owner'), validateBody(offerSchema), notImplemented);
router.put('/:id', requireAuth, requireRole('Owner'), notImplemented);
router.delete('/:id', requireAuth, requireRole('Owner'), notImplemented);
router.post('/:id/products', requireAuth, requireRole('Owner'), notImplemented);

export default router;
