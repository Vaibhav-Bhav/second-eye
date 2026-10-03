import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { checkoutSchema } from '@secondeye/validation';
import { checkoutLimiter } from '../middleware/rateLimit.middleware';
import { notImplemented } from '../controllers/_stub.controller';
import { listOrders, downloadInvoice } from '../controllers/orders.controller';

const router = Router();
router.use(requireAuth);

router.post('/checkout', requireRole('Customer'), checkoutLimiter, validateBody(checkoutSchema), notImplemented); // 8.1
router.get('/', listOrders);
router.get('/:id', notImplemented);           // 8.3
router.post('/:id/cancel', requireRole('Customer'), notImplemented); // 8.4
router.get('/:id/invoice', requireAuth, downloadInvoice);

export default router;
