import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { reviewSchema } from '@secondeye/validation';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

router.get('/product/:variantId', notImplemented); // 17.1 — public, approved only
router.post('/', requireAuth, requireRole('Customer'), validateBody(reviewSchema), notImplemented); // 17.2 — verified purchase enforced in controller
router.put('/:id/hide', requireAuth, requireRole('Owner'), notImplemented); // 17.3 — soft-hide, not delete

export default router;
