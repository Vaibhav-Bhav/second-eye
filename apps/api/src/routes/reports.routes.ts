import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Branch Manager', 'Owner'));

router.get('/sales', notImplemented);
router.get('/inventory', notImplemented);
router.get('/low-stock', notImplemented);
router.get('/branch-performance', requireRole('Owner'), notImplemented);
router.get('/customers', requireRole('Owner'), notImplemented);

export default router;
