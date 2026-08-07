import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

router.post('/product-images', requireAuth, requireRole('Owner'), notImplemented); // 16.1
router.post('/profile-image', requireAuth, notImplemented);                        // 16.2
router.post('/face-image', notImplemented);                                        // 16.3 — public

export default router;
