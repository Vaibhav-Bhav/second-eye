import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { offlineSaleSchema } from '@secondeye/validation';
import { createOfflineSale, getInvoice, shareInvoice } from '../controllers/billing.controller';

const router = Router();
router.use(requireAuth);

router.get('/invoices/:id', getInvoice);
router.post('/offline-sale', requireRole('Branch Manager', 'Owner'), validateBody(offlineSaleSchema), createOfflineSale);
router.post('/invoices/:id/share', shareInvoice);

export default router;
