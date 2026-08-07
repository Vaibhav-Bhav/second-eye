import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { inventoryAdjustmentSchema, stockTransferSchema } from '@secondeye/validation';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();
router.use(requireAuth, requireRole('Branch Manager', 'Owner'));

router.get('/', notImplemented);                     // 12.1 — RLS scopes by branch automatically
router.get('/:id', notImplemented);                  // 12.2
router.get('/:id/transactions', notImplemented);      // 12.3
router.post('/receive-stock', notImplemented);         // 11.4
router.post('/adjustment', validateBody(inventoryAdjustmentSchema), notImplemented); // INV-003
router.get('/transfers', notImplemented);              // 12.4
router.post('/transfers', validateBody(stockTransferSchema), notImplemented);        // 12.5 / 11.5
router.post('/transfers/:id/complete', notImplemented); // 12.6

export default router;
