import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Owner'));

router.get('/company', notImplemented);
router.put('/company', notImplemented);
router.get('/branches', notImplemented);
router.post('/branches', notImplemented);
router.put('/branches/:id', notImplemented);
router.put('/payment', notImplemented);

export default router;
