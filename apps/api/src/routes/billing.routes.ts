import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth);

router.get('/invoices/:id', notImplemented);
router.post('/offline-sale', requireRole('Branch Manager', 'Owner'), notImplemented); // 11.3
router.post('/invoices/:id/share', notImplemented); // BILL-004

export default router;
