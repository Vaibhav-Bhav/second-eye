import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth);

router.get('/dashboard', requireRole('Owner', 'Branch Manager'), notImplemented); // scoped by role
router.get('/managers', requireRole('Owner'), notImplemented);
router.post('/managers', requireRole('Owner'), notImplemented);
router.put('/managers/:id', requireRole('Owner'), notImplemented);
router.put('/managers/:id/disable', requireRole('Owner'), notImplemented);
router.get('/activity', requireRole('Owner'), notImplemented);

export default router;
